import { encode } from '../../../codec/src/index.ts';
import type { FunctionPair, Literals, Param, TypeShape } from '../functions.ts';
import { GENERATOR_LIMITS, generatorSpecSchema } from '../inputs.ts';
import type { GeneratorSpec, ParamPlan, PlanInputs, PlannedSpec } from '../inputs.ts';
import { DEFAULT_BUDGET, hash32 } from '../run.ts';

/** Shapes nested deeper than this get a constant instead of a generator. */
const MAX_SHAPE_DEPTH = 3;
/** Most model specs kept for one parameter. */
const MAX_MODEL_SPECS = 12;
/** Characters added to every alphabet mined from the code, so there is something between the delimiters. */
const FILLER = ['a', 'b', '0', '1', ' '];

const constant = (value: unknown): GeneratorSpec => ({ kind: 'constant', value: encode(value) });
const integer = (min: number, max: number): GeneratorSpec => ({ kind: 'integer', min, max });
const text = (maxLength: number): GeneratorSpec => ({ kind: 'string', minLength: 0, maxLength, alphabet: null });
const oneOf = (options: GeneratorSpec[]): GeneratorSpec => {
  const [first] = options;
  return first !== undefined && options.length === 1 ? first : { kind: 'oneOf', options: options.slice(0, GENERATOR_LIMITS.options) };
};
const unique = <T>(items: T[]): T[] => [...new Set(items)];

/** The generators a shape stands for, as alternatives. */
function alternatives(shape: TypeShape, depth: number): GeneratorSpec[] {
  if (depth > MAX_SHAPE_DEPTH) return [constant(null)];
  const one = (inner: TypeShape): GeneratorSpec => oneOf(alternatives(inner, depth + 1));
  switch (shape.kind) {
    case 'string':
      return [text(12)];
    case 'number':
      return [integer(-100, 100), { kind: 'float', min: -1000, max: 1000, decimals: 2 }, { kind: 'float', min: -2, max: 2, decimals: 3 }];
    case 'boolean':
      return [{ kind: 'boolean' }];
    case 'bigint':
      return [oneOf([0n, 1n, -1n, 2n ** 64n].map(constant))];
    case 'date':
      return [{ kind: 'date', min: '1970-01-01T00:00:00.000Z', max: '2100-01-01T00:00:00.000Z' }, constant(new Date(Number.NaN))];
    case 'null':
      return [constant(null)];
    case 'undefined':
    case 'unsupported':
      return [constant(undefined)];
    case 'literal':
      return [constant(shape.value)];
    case 'enum':
      return [oneOf(shape.values.map(constant))];
    case 'array':
      return [{ kind: 'array', item: one(shape.element), minLength: 0, maxLength: 6 }];
    case 'tuple':
      return [{ kind: 'tuple', items: shape.elements.slice(0, GENERATOR_LIMITS.tupleItems).map(one) }];
    case 'object': {
      const named = shape.fields.map((field) => ({ key: field.name, spec: one(field.shape), optional: field.optional }));
      const taken = new Set(named.map((field) => field.key));
      const { index } = shape;
      const extra = index ? ['a', 'b', '1'].filter((key) => !taken.has(key)).map((key) => ({ key, spec: one(index), optional: true })) : [];
      return [{ kind: 'record', fields: [...named, ...extra].slice(0, GENERATOR_LIMITS.recordFields) }];
    }
    case 'union':
      return shape.options.flatMap((option) => alternatives(option, depth)).slice(0, GENERATOR_LIMITS.options);
    case 'bytes':
      return [{ kind: 'bytes', type: shape.type, minLength: 0, maxLength: 8 }];
    case 'map':
      return [constant(new Map())];
    case 'set':
      return [constant(new Set())];
    case 'unknown': {
      const scalars = [integer(-10, 10), text(8), { kind: 'boolean' } as const, constant(null)];
      return depth > 0 ? [oneOf(scalars)] : [...scalars, constant(undefined), { kind: 'array', item: integer(-10, 10), minLength: 0, maxLength: 4 }];
    }
  }
}

/** True when a value of this kind is one of the things the parameter may be. */
const takes = (shape: TypeShape, kind: 'string' | 'number'): boolean =>
  shape.kind === kind || shape.kind === 'unknown' || (shape.kind === 'union' && shape.options.some((option) => takes(option, kind)));

/** Generators mined from the literals of both versions: each number with its two neighbours; the strings as tokens, as an alphabet and as they are. */
function fromLiterals(shape: TypeShape, literals: Literals): GeneratorSpec[] {
  const specs: GeneratorSpec[] = [];
  if (takes(shape, 'number') && literals.numbers.length > 0) {
    const near = unique(literals.numbers.flatMap((n) => [n - 1, n, n + 1])).map(constant);
    for (let at = 0; at < near.length && at < 3 * GENERATOR_LIMITS.options; at += GENERATOR_LIMITS.options) {
      specs.push(oneOf(near.slice(at, at + GENERATOR_LIMITS.options)));
    }
  }
  if (takes(shape, 'string') && literals.strings.length > 0) {
    const chars = unique([...literals.strings.flatMap((literal) => [...literal]), ...FILLER]);
    const words = literals.strings.filter((literal) => literal.length > 1 && literal.length <= GENERATOR_LIMITS.tokenLength);
    const digits = literals.numbers.filter((n) => Number.isInteger(n) && n >= 0).map(String);
    const tokens = unique([...chars, ...words, ...digits]).slice(0, GENERATOR_LIMITS.tokens);
    specs.push({ kind: 'tokens', tokens, minCount: 0, maxCount: 8 });
    specs.push({ kind: 'string', minLength: 0, maxLength: 12, alphabet: chars.slice(0, GENERATOR_LIMITS.alphabetLength).join('') });
    specs.push(oneOf(literals.strings.filter((literal) => literal.length <= GENERATOR_LIMITS.stringLength).map(constant)));
  }
  return specs;
}

function planParam(param: Param, literals: Literals, proposed: ParamPlan[]): ParamPlan {
  const fromType = [...alternatives(param.shape, 0), ...(param.optional ? [constant(undefined)] : [])];
  const fromModel = proposed
    .filter((plan) => plan.param === param.name)
    .flatMap((plan) => plan.specs.map((planned) => planned.spec))
    .slice(0, MAX_MODEL_SPECS);
  const sources: [PlannedSpec['source'], GeneratorSpec[]][] = [
    ['type', fromType],
    ['literal', fromLiterals(param.shape, literals)],
    ['model', fromModel],
  ];
  const specs = sources.flatMap(([source, list]) =>
    list.filter((spec) => generatorSpecSchema.safeParse(spec).success).map((spec, i) => ({ id: `${param.name}:${source}${i}`, source, spec })),
  );
  return { param: param.name, specs: specs.length > 0 ? specs : [{ id: `${param.name}:type0`, source: 'type', spec: constant(undefined) }] };
}

export const planInputs: PlanInputs = (pair: FunctionPair, proposed: ParamPlan[] = []) => ({
  functionId: pair.id,
  seed: hash32(pair.id),
  runs: DEFAULT_BUDGET.maxInputs,
  params: pair.params.map((param) => planParam(param, pair.literals, proposed)),
});
