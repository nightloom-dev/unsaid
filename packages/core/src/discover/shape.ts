import type { Expression, Node, ParameterDeclaration, SourceFile, TypeNode } from 'typescript';
import type { FieldShape, Param, TypeShape } from '../functions.ts';
import type { Fn, TS } from './module.ts';

/** The type declarations a shape may refer to by name, and the parser. */
export interface Scope {
  ts: TS;
  types: Map<string, Node>;
}

const UNKNOWN: TypeShape = { kind: 'unknown' };
const unsupported = (reason: string): TypeShape => ({ kind: 'unsupported', reason });
const BYTES = /^(ArrayBuffer|Int8Array|Uint8Array|Uint8ClampedArray|Int16Array|Uint16Array|Int32Array|Uint32Array|Float32Array|Float64Array|BigInt64Array|BigUint64Array)$/;
const DOM = /^(HTML\w*|SVG\w*|Element|Node|Document|Window|Event|EventTarget|NodeList)$/;
/** Aliases nested deeper than this are not followed. */
const MAX_DEPTH = 8;

/** The shape of a type annotation, read from syntax. What does not resolve is `unknown`. */
function shapeOf(scope: Scope, node: TypeNode | undefined, depth = 0): TypeShape {
  const { ts } = scope;
  if (node === undefined || depth > MAX_DEPTH) return UNKNOWN;
  const inner = (next: TypeNode | undefined): TypeShape => shapeOf(scope, next, depth + 1);
  const K = ts.SyntaxKind;
  switch (node.kind) {
    case K.StringKeyword:
      return { kind: 'string' };
    case K.NumberKeyword:
      return { kind: 'number' };
    case K.BooleanKeyword:
      return { kind: 'boolean' };
    case K.BigIntKeyword:
      return { kind: 'bigint' };
    case K.UndefinedKeyword:
    case K.VoidKeyword:
      return { kind: 'undefined' };
    case K.SymbolKeyword:
      return unsupported('symbol');
  }
  if (ts.isParenthesizedTypeNode(node)) return inner(node.type);
  if (ts.isTypeOperatorNode(node)) return node.operator === K.ReadonlyKeyword ? inner(node.type) : UNKNOWN;
  if (ts.isFunctionTypeNode(node) || ts.isConstructorTypeNode(node)) return unsupported('function');
  if (ts.isArrayTypeNode(node)) return { kind: 'array', element: inner(node.elementType) };
  if (ts.isUnionTypeNode(node)) return { kind: 'union', options: node.types.map(inner) };
  if (ts.isLiteralTypeNode(node)) {
    const literal = node.literal;
    if (literal.kind === K.NullKeyword) return { kind: 'null' };
    if (literal.kind === K.TrueKeyword || literal.kind === K.FalseKeyword) return { kind: 'literal', value: literal.kind === K.TrueKeyword };
    if (ts.isStringLiteral(literal) || ts.isNoSubstitutionTemplateLiteral(literal)) return { kind: 'literal', value: literal.text };
    const value = Number(literal.getText().replace(/\s/g, ''));
    return Number.isNaN(value) ? UNKNOWN : { kind: 'literal', value };
  }
  if (ts.isTupleTypeNode(node)) {
    if (node.elements.some((element) => ts.isRestTypeNode(element))) return { kind: 'array', element: UNKNOWN };
    return {
      kind: 'tuple',
      elements: node.elements.map((element) => {
        const part = ts.isNamedTupleMember(element) ? element.type : element;
        const optional = ts.isOptionalTypeNode(part) || (ts.isNamedTupleMember(element) && element.questionToken !== undefined);
        const shape = inner(ts.isOptionalTypeNode(part) ? part.type : part);
        return optional ? { kind: 'union', options: [shape, { kind: 'undefined' }] } : shape;
      }),
    };
  }
  if (ts.isTypeLiteralNode(node)) return objectOf(scope, node.members, depth);
  if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)) {
    const name = node.typeName.text;
    const [first, second] = node.typeArguments ?? [];
    if (name === 'Date') return { kind: 'date' };
    if (BYTES.test(name)) return { kind: 'bytes', type: name as Extract<TypeShape, { kind: 'bytes' }>['type'] };
    if (name === 'Array' || name === 'ReadonlyArray') return { kind: 'array', element: inner(first) };
    if (name === 'Set' || name === 'ReadonlySet') return { kind: 'set', element: inner(first) };
    if (name === 'Map' || name === 'ReadonlyMap') return { kind: 'map', key: inner(first), value: inner(second) };
    if (name === 'Readonly' || name === 'Required' || name === 'NonNullable') return inner(first);
    if (name === 'Record') return { kind: 'object', fields: [], index: inner(second) };
    if (name === 'Partial') {
      const whole = inner(first);
      return whole.kind === 'object' ? { ...whole, fields: whole.fields.map((field) => ({ ...field, optional: true })) } : whole;
    }
    if (name === 'Function') return unsupported('function');
    if (name === 'Promise') return unsupported('promise');
    if (DOM.test(name) && !scope.types.has(name)) return unsupported('DOM node');
    return declared(scope, scope.types.get(name), depth);
  }
  return UNKNOWN;
}

function objectOf(scope: Scope, members: readonly Node[], depth: number): TypeShape {
  const { ts } = scope;
  const fields: FieldShape[] = [];
  let index: TypeShape | undefined;
  for (const member of members) {
    if (ts.isIndexSignatureDeclaration(member)) index = shapeOf(scope, member.type, depth + 1);
    if (!(ts.isPropertySignature(member) || ts.isMethodSignature(member)) || ts.isComputedPropertyName(member.name)) continue;
    const shape = ts.isPropertySignature(member) ? shapeOf(scope, member.type, depth + 1) : unsupported('function');
    fields.push({ name: member.name.text, shape, optional: member.questionToken !== undefined });
  }
  return index === undefined ? { kind: 'object', fields } : { kind: 'object', fields, index };
}

/** The shape of a named type declared in the scope. */
function declared(scope: Scope, node: Node | undefined, depth: number): TypeShape {
  const { ts } = scope;
  if (node === undefined) return UNKNOWN;
  if (ts.isClassDeclaration(node)) return unsupported('class instance');
  if (ts.isTypeAliasDeclaration(node)) return shapeOf(scope, node.type, depth + 1);
  if (ts.isInterfaceDeclaration(node)) {
    const own = objectOf(scope, node.members, depth);
    const parents = (node.heritageClauses ?? [])
      .flatMap((clause) => clause.types)
      .map((parent) => (ts.isIdentifier(parent.expression) ? declared(scope, scope.types.get(parent.expression.text), depth + 1) : UNKNOWN));
    const inherited = parents.flatMap((parent) => (parent.kind === 'object' ? parent.fields : []));
    return own.kind === 'object' ? { ...own, fields: [...inherited, ...own.fields] } : own;
  }
  if (ts.isEnumDeclaration(node)) {
    const values: (string | number)[] = [];
    let next = 0;
    for (const member of node.members) {
      const init = member.initializer;
      if (init !== undefined && ts.isStringLiteral(init)) values.push(init.text);
      else {
        const value = init === undefined ? next : Number(init.getText());
        if (Number.isNaN(value)) continue;
        values.push(value);
        next = value + 1;
      }
    }
    return { kind: 'enum', name: node.name.text, values };
  }
  return UNKNOWN;
}

/** The shape a default value suggests when there is no annotation. */
function fromDefault(ts: TS, init: Expression | undefined): TypeShape {
  if (init === undefined) return UNKNOWN;
  const K = ts.SyntaxKind;
  if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init) || ts.isTemplateExpression(init)) return { kind: 'string' };
  if (ts.isNumericLiteral(init) || (ts.isPrefixUnaryExpression(init) && ts.isNumericLiteral(init.operand))) return { kind: 'number' };
  if (init.kind === K.TrueKeyword || init.kind === K.FalseKeyword) return { kind: 'boolean' };
  if (ts.isBigIntLiteral(init)) return { kind: 'bigint' };
  if (ts.isArrayLiteralExpression(init)) return { kind: 'array', element: UNKNOWN };
  if (ts.isNewExpression(init) && init.expression.getText() === 'Date') return { kind: 'date' };
  return UNKNOWN;
}

/** Removes what an input can simply leave out (an optional field, one option of a union); what cannot be left out makes the whole shape unsupported. */
function usable(shape: TypeShape): TypeShape {
  switch (shape.kind) {
    case 'array':
    case 'set': {
      const element = usable(shape.element);
      return element.kind === 'unsupported' ? element : { ...shape, element };
    }
    case 'tuple': {
      const elements = shape.elements.map(usable);
      return elements.find((element) => element.kind === 'unsupported') ?? { ...shape, elements };
    }
    case 'map': {
      const [key, value] = [usable(shape.key), usable(shape.value)];
      return key.kind === 'unsupported' ? key : value.kind === 'unsupported' ? value : { ...shape, key, value };
    }
    case 'union': {
      const options = shape.options.map(usable);
      const left = options.filter((option) => option.kind !== 'unsupported');
      return left.length === 0 ? (options[0] ?? UNKNOWN) : left.length === 1 && left[0] ? left[0] : { ...shape, options: left };
    }
    case 'object': {
      const fields = shape.fields.map((field) => ({ ...field, shape: usable(field.shape) }));
      const blocking = fields.find((field) => field.shape.kind === 'unsupported' && !field.optional);
      if (blocking) return blocking.shape;
      return { ...shape, fields: fields.filter((field) => field.shape.kind !== 'unsupported') };
    }
    default:
      return shape;
  }
}

/** The parameters callers pass: a TypeScript `this` annotation is not one. */
const passed = (ts: TS, fn: Fn): ParameterDeclaration[] =>
  fn.parameters.filter((parameter) => !(ts.isIdentifier(parameter.name) && parameter.name.text === 'this'));

/** The parameters of `fn`. A parameter without an annotation takes the type of the same position in `other`, then the shape of its default. */
export function paramsOf(scope: Scope, fn: Fn, file: SourceFile, other?: { fn: Fn; scope: Scope }): Param[] {
  const { ts } = scope;
  return passed(ts, fn).map((parameter, i) => {
    const optional = parameter.questionToken !== undefined || parameter.initializer !== undefined;
    const borrowed = parameter.type === undefined && other ? passed(ts, other.fn)[i]?.type : undefined;
    let shape = parameter.type ? shapeOf(scope, parameter.type) : borrowed && other ? shapeOf(other.scope, borrowed) : fromDefault(ts, parameter.initializer);
    shape = parameter.dotDotDotToken ? unsupported('rest parameter') : usable(shape);
    if (shape.kind === 'unsupported' && optional && !parameter.dotDotDotToken) shape = { kind: 'undefined' };
    return {
      name: ts.isIdentifier(parameter.name) ? parameter.name.text : `arg${i}`,
      shape,
      optional,
      typeText: parameter.type?.getText(file) ?? '',
    };
  });
}
