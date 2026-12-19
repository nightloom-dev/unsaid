import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { encode, same, toSource } from './index.ts';
import type { Encoded } from './index.ts';

const GLOBALS: Record<string, unknown> = { NaN: Number.NaN, Infinity: Number.POSITIVE_INFINITY };

/** Reads the expression back from its syntax tree, without running it: the value it would evaluate to, encoded. */
function read(node: ts.Expression): Encoded {
  const list = (items: readonly ts.Expression[]): Encoded[] => items.map(read);
  const first = (call: ts.NewExpression): ts.Expression => {
    const arg = call.arguments?.[0];
    if (arg === undefined) throw new Error(`no argument in ${call.getText()}`);
    return arg;
  };
  if (ts.isParenthesizedExpression(node)) return read(node.expression);
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isBigIntLiteral(node)) return { $: 'bigint', value: node.text.slice(0, -1) };
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isIdentifier(node)) return encode(GLOBALS[node.text]);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) {
    const inner = read(node.operand);
    if (typeof inner === 'number') return encode(-inner);
    if (same(inner, { $: 'inf' })) return { $: '-inf' };
    return { $: 'bigint', value: `-${(inner as { value: string }).value}` };
  }
  if (ts.isArrayLiteralExpression(node)) return list(node.elements);
  if (ts.isObjectLiteralExpression(node)) {
    return Object.fromEntries(
      node.properties.map((property) => {
        if (!ts.isPropertyAssignment(property)) throw new Error(`unexpected ${property.getText()}`);
        const name = property.name;
        const key = ts.isComputedPropertyName(name) ? String(read(name.expression)) : name.text;
        return [key.startsWith('$') ? `$${key}` : key, read(property.initializer)];
      }),
    );
  }
  if (ts.isPropertyAccessExpression(node) && node.name.text === 'buffer') {
    return { ...(read(node.expression) as { [key: string]: Encoded }), type: 'ArrayBuffer' };
  }
  if (ts.isCallExpression(node) && node.expression.getText() === 'Object.assign') {
    const [target, extra] = list(node.arguments) as [{ [key: string]: Encoded }, { [key: string]: Encoded }];
    return { ...target, ...extra };
  }
  if (ts.isNewExpression(node)) {
    const name = node.expression.getText();
    if (name === 'Date') return { $: 'date', iso: same(read(first(node)), { $: 'nan' }) ? null : read(first(node)) };
    if (name === 'Map') return { $: 'map', entries: read(first(node)) };
    if (name === 'Set') return { $: 'set', values: read(first(node)) as Encoded[] };
    if (name === 'RegExp') return { $: 'regexp', source: read(first(node)), flags: read(node.arguments?.[1] ?? first(node)) };
    if (name.endsWith('Error')) return { $: 'error', name, message: read(first(node)) };
    return { $: 'bytes', type: name, values: read(first(node)) };
  }
  throw new Error(`unexpected syntax: ${node.getText()}`);
}

function parse(text: string): ts.Expression {
  const file = ts.createSourceFile('value.ts', `(${text});`, ts.ScriptTarget.Latest, true);
  const statement = file.statements[0];
  if (file.statements.length !== 1 || statement === undefined || !ts.isExpressionStatement(statement)) {
    throw new Error(`not one expression: ${text}`);
  }
  expect(ts.transpileModule(file.text, { reportDiagnostics: true }).diagnostics).toStrictEqual([]);
  return statement.expression;
}

class Point {
  x = 1;
}

describe('toSource', () => {
  it('writes each form as the expression a developer would type', () => {
    const cases: [unknown, string][] = [
      ['a,"b,c\n', '"a,\\"b,c\\n"'],
      [[undefined, null, Number.NaN, -0, Number.NEGATIVE_INFINITY, -10n], '[undefined, null, NaN, -0, -Infinity, -10n]'],
      [{ a: 1, 'b c': [true], $sum: {}, ['__proto__']: 2 }, '{ $sum: {}, ["__proto__"]: 2, a: 1, "b c": [true] }'],
      [new Date(0), 'new Date("1970-01-01T00:00:00.000Z")'],
      [new Date(Number.NaN), 'new Date(NaN)'],
      [new Map([['k', [1]]]), 'new Map([["k", [1]]])'],
      [new Set([2, 1]), 'new Set([1, 2])'],
      [new Uint8Array([163, 255]), 'new Uint8Array([163, 255])'],
      [new Uint8Array([7]).buffer, 'new Uint8Array([7]).buffer'],
      [/a\/b"/gi, 'new RegExp("a\\\\/b\\"", "gi")'],
      [new RangeError('too far'), 'new RangeError("too far")'],
      [Object.assign(new Error('no'), { name: 'ParseError' }), 'Object.assign(new Error("no"), { name: "ParseError" })'],
      [new Point(), '{ x: 1 }'],
      [() => 1, 'undefined'],
    ];
    for (const [value, text] of cases) expect(toSource(encode(value))).toBe(text);
  });

  it('gives text that parses as one expression and reads back as the same value', () => {
    const values: unknown[] = [
      ['', 'line\u2028break', "it's", '\\', '`${x}`'],
      [0, -0, 1.5e-7, -1e21, Number.MAX_SAFE_INTEGER, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
      [0n, -(2n ** 70n), true, false, null, undefined],
      { nested: { $: 'not a tag', $$: 1, 'a-b': [{}], 1: 'one' }, list: [[[]]] },
      new Map<unknown, unknown>([[{ k: -0 }, new Set([new Date(Number.NaN), new Date(1e12)])]]),
      [new Float64Array([0.5, Number.NaN, -0]), new BigInt64Array([-5n]), new Uint8ClampedArray(3), new Uint8Array([1]).buffer],
      [/^,(?=")/u, new TypeError('bad "quote"'), Object.assign(new Error('x'), { name: 'Custom' })],
    ];
    for (const value of values) {
      const e = encode(value);
      expect(same(read(parse(toSource(e))), e)).toBe(true);
    }
  });
});
