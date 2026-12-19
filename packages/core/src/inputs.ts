import { canonical } from '../../codec/src/index.ts';
import type { BytesType, Encoded } from '../../codec/src/index.ts';
import { z } from 'zod';
import type { FunctionPair } from './functions.ts';

/** Upper bounds of the generator catalogue. A spec past any of them is invalid, whoever wrote it. */
export const GENERATOR_LIMITS = {
  /** Levels of nesting of specs. */
  depth: 6,
  /** Most values one generated input can hold, counted from the `max` sizes of the spec. */
  weight: 5000,
  stringLength: 200,
  alphabetLength: 100,
  tokens: 32,
  tokenLength: 40,
  tokenCount: 40,
  templateParts: 16,
  padDigits: 12,
  floatDecimals: 12,
  bytesLength: 256,
  arrayLength: 50,
  tupleItems: 8,
  recordFields: 16,
  options: 16,
  /** Length of the canonical text of a `constant` value. */
  constantChars: 2000,
} as const;

/** One part of a `template` string: fixed text, or a slot filled by a generator. */
export type TemplatePart =
  | { text: string }
  /** The slot value is written with `String()`; a number is left-padded with zeros to `pad` digits (0: no padding). */
  | { slot: GeneratorSpec; pad: number };

/** One field of a `record` generator. An optional field is left out of about half of the generated objects. */
export interface RecordField {
  key: string;
  spec: GeneratorSpec;
  optional: boolean;
}

/** A generator from the typed catalogue. Code builds these from types and literals; the model may only propose them. Every size is bounded by `GENERATOR_LIMITS`. */
export type GeneratorSpec =
  /** Always this value. */
  | { kind: 'constant'; value: Encoded }
  | { kind: 'boolean' }
  /** A whole number from `min` to `max`, both included. */
  | { kind: 'integer'; min: number; max: number }
  /** A number from `min` to `max` rounded to `decimals` fraction digits. */
  | { kind: 'float'; min: number; max: number; decimals: number }
  /** A string of characters from `alphabet`; `null` means printable ASCII plus a few characters outside it. */
  | { kind: 'string'; minLength: number; maxLength: number; alphabet: string | null }
  /** A string made of `minCount` to `maxCount` tokens picked from `tokens` with repeats, joined with nothing between them. */
  | { kind: 'tokens'; tokens: string[]; minCount: number; maxCount: number }
  /** A string made of its parts in order, for example an impossible date `2024-02-30`. */
  | { kind: 'template'; parts: TemplatePart[] }
  /** A `Date` between two instants written as ISO 8601 text, both included. */
  | { kind: 'date'; min: string; max: string }
  /** A typed array or `ArrayBuffer` with `minLength` to `maxLength` elements over the whole range of its element type. */
  | { kind: 'bytes'; type: BytesType; minLength: number; maxLength: number }
  | { kind: 'array'; item: GeneratorSpec; minLength: number; maxLength: number }
  | { kind: 'tuple'; items: GeneratorSpec[] }
  /** A plain object with these fields. */
  | { kind: 'record'; fields: RecordField[] }
  /** One of the options, each as likely as the others. */
  | { kind: 'oneOf'; options: GeneratorSpec[] }
  /** `spec`, or sometimes the empty value named by `empty`. */
  | { kind: 'nullable'; spec: GeneratorSpec; empty: 'null' | 'undefined' };

const L = GENERATOR_LIMITS;
const size = (max: number): z.ZodNumber => z.int().min(0).max(max);
const BYTES_TYPES = [
  'ArrayBuffer',
  'Int8Array',
  'Uint8Array',
  'Uint8ClampedArray',
  'Int16Array',
  'Uint16Array',
  'Int32Array',
  'Uint32Array',
  'Float32Array',
  'Float64Array',
  'BigInt64Array',
  'BigUint64Array',
] as const satisfies readonly BytesType[];

const node: z.ZodType<GeneratorSpec> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('constant'), value: z.json() }),
    z.strictObject({ kind: z.literal('boolean') }),
    z.strictObject({ kind: z.literal('integer'), min: z.int(), max: z.int() }),
    z.strictObject({ kind: z.literal('float'), min: z.number(), max: z.number(), decimals: size(L.floatDecimals) }),
    z.strictObject({
      kind: z.literal('string'),
      minLength: size(L.stringLength),
      maxLength: size(L.stringLength),
      alphabet: z.string().min(1).max(L.alphabetLength).nullable(),
    }),
    z.strictObject({
      kind: z.literal('tokens'),
      tokens: z.array(z.string().min(1).max(L.tokenLength)).min(1).max(L.tokens),
      minCount: size(L.tokenCount),
      maxCount: size(L.tokenCount),
    }),
    z.strictObject({
      kind: z.literal('template'),
      parts: z
        .array(
          z.union([
            z.strictObject({ text: z.string().max(L.stringLength) }),
            z.strictObject({ slot: node, pad: size(L.padDigits) }),
          ]),
        )
        .min(1)
        .max(L.templateParts),
    }),
    z.strictObject({ kind: z.literal('date'), min: z.string().max(40), max: z.string().max(40) }),
    z.strictObject({
      kind: z.literal('bytes'),
      type: z.enum(BYTES_TYPES),
      minLength: size(L.bytesLength),
      maxLength: size(L.bytesLength),
    }),
    z.strictObject({
      kind: z.literal('array'),
      item: node,
      minLength: size(L.arrayLength),
      maxLength: size(L.arrayLength),
    }),
    z.strictObject({ kind: z.literal('tuple'), items: z.array(node).max(L.tupleItems) }),
    z.strictObject({
      kind: z.literal('record'),
      fields: z
        .array(z.strictObject({ key: z.string().max(L.tokenLength), spec: node, optional: z.boolean() }))
        .max(L.recordFields),
    }),
    z.strictObject({ kind: z.literal('oneOf'), options: z.array(node).min(1).max(L.options) }),
    z.strictObject({ kind: z.literal('nullable'), spec: node, empty: z.enum(['null', 'undefined']) }),
  ]),
);

function children(spec: GeneratorSpec): GeneratorSpec[] {
  switch (spec.kind) {
    case 'template':
      return spec.parts.flatMap((part) => ('slot' in part ? [part.slot] : []));
    case 'array':
      return [spec.item];
    case 'tuple':
      return spec.items;
    case 'record':
      return spec.fields.map((field) => field.spec);
    case 'oneOf':
      return spec.options;
    case 'nullable':
      return [spec.spec];
    default:
      return [];
  }
}

/** Most values one generated input can hold. */
function weight(spec: GeneratorSpec): number {
  const parts = children(spec).map(weight);
  if (spec.kind === 'array') return 1 + spec.maxLength * weight(spec.item);
  if (spec.kind === 'oneOf') return Math.max(...parts);
  return parts.reduce((sum, part) => sum + part, 1);
}

/** What the shape of one node cannot say: ordered bounds, real dates, the size of a constant. */
function ownFlaw(spec: GeneratorSpec): string | null {
  switch (spec.kind) {
    case 'constant':
      return canonical(spec.value).length > L.constantChars ? 'constant is too large' : null;
    case 'integer':
    case 'float':
      return spec.min > spec.max ? 'min is above max' : null;
    case 'string':
    case 'bytes':
    case 'array':
      return spec.minLength > spec.maxLength ? 'minLength is above maxLength' : null;
    case 'tokens':
      return spec.minCount > spec.maxCount ? 'minCount is above maxCount' : null;
    case 'date': {
      const [min, max] = [Date.parse(spec.min), Date.parse(spec.max)];
      if (Number.isNaN(min) || Number.isNaN(max)) return 'min or max is not a date';
      return min > max ? 'min is above max' : null;
    }
    default:
      return null;
  }
}

function flaw(spec: GeneratorSpec, depth: number): string | null {
  if (depth > L.depth) return `nested deeper than ${L.depth} levels`;
  return (
    ownFlaw(spec) ??
    children(spec)
      .map((child) => flaw(child, depth + 1))
      .find((found) => found !== null) ??
    null
  );
}

/** Validates a generator spec from outside (the model, a gallery file): shape, every size bound, ordered ranges, depth and total weight. */
export const generatorSpecSchema: z.ZodType<GeneratorSpec> = node.superRefine((spec, ctx) => {
  const found = flaw(spec, 1) ?? (weight(spec) > L.weight ? `can make more than ${L.weight} values` : null);
  if (found !== null) ctx.addIssue({ code: 'custom', message: found });
});

/** Where a spec came from: the parameter type, a literal in the code, or a proposal of the model. */
export type SpecSource = 'type' | 'literal' | 'model';

/** One generator of a parameter. */
export interface PlannedSpec {
  /** Unique in its `InputPlan`; `Example.specIds` points here. */
  id: string;
  source: SpecSource;
  spec: GeneratorSpec;
}

/** The generators of one parameter. Each generated input draws every argument from one of that parameter's specs. */
export interface ParamPlan {
  /** `Param.name` of the function pair. */
  param: string;
  specs: PlannedSpec[];
}

/** Everything needed to generate the same inputs again. */
export interface InputPlan {
  functionId: string;
  /** Unsigned 32-bit seed of the generator, derived from `functionId`. */
  seed: number;
  /** How many inputs to generate. */
  runs: number;
  /** One entry per parameter of the pair, in parameter order. */
  params: ParamPlan[];
}

/**
 * Builds the input plan of a pair: specs from parameter types and from literals, plus the proposed ones that pass
 * `generatorSpecSchema` and name a real parameter. Invalid proposals are dropped; type and literal specs are always kept.
 */
export type PlanInputs = (pair: FunctionPair, proposed?: ParamPlan[]) => InputPlan;
