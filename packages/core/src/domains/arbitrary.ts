import * as fc from 'fast-check';
import { decode, encode } from '../../../codec/src/index.ts';
import type { BytesType } from '../../../codec/src/index.ts';
import type { GeneratorSpec } from '../inputs.ts';

/** The characters of a `string` spec without an alphabet: printable ASCII and a few characters outside it. */
const DEFAULT_ALPHABET = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), '\n', '\t', 'é', 'ß', '日', '😀'];

/** The range of whole numbers each binary container is filled from. */
const ELEMENT_RANGE: Record<BytesType, [number, number]> = {
  ArrayBuffer: [0, 255],
  Int8Array: [-128, 127],
  Uint8Array: [0, 255],
  Uint8ClampedArray: [0, 255],
  Int16Array: [-32768, 32767],
  Uint16Array: [0, 65535],
  Int32Array: [-2147483648, 2147483647],
  Uint32Array: [0, 4294967295],
  Float32Array: [-4096, 4096],
  Float64Array: [-4096, 4096],
  BigInt64Array: [-4096, 4096],
  BigUint64Array: [0, 4096],
};

function element(type: BytesType): fc.Arbitrary<number | bigint> {
  const [min, max] = ELEMENT_RANGE[type];
  const whole = fc.integer({ min, max });
  if (type === 'BigInt64Array' || type === 'BigUint64Array') return whole.map((n) => BigInt(n));
  return type === 'Float32Array' || type === 'Float64Array' ? whole.map((n) => n / 8) : whole;
}

const padded = (value: unknown, pad: number): string =>
  typeof value === 'number' ? `${value < 0 ? '-' : ''}${String(Math.abs(value)).padStart(pad, '0')}` : String(value);

/** The fast-check arbitrary of a spec. It makes JavaScript values; shrinking comes from fast-check. */
export function arbitraryOf(spec: GeneratorSpec): fc.Arbitrary<unknown> {
  switch (spec.kind) {
    case 'constant':
      return fc.constant(decode(spec.value));
    case 'boolean':
      return fc.boolean();
    case 'integer':
      return fc.integer({ min: spec.min, max: spec.max });
    case 'float': {
      const scale = 10 ** spec.decimals;
      const [min, max] = [Math.ceil(spec.min * scale), Math.floor(spec.max * scale)];
      const exact = Number.isSafeInteger(min) && Number.isSafeInteger(max) && min <= max;
      return exact ? fc.integer({ min, max }).map((n) => n / scale) : fc.double({ min: spec.min, max: spec.max, noNaN: true });
    }
    case 'string': {
      const unit = fc.constantFrom(...(spec.alphabet === null ? DEFAULT_ALPHABET : [...spec.alphabet]));
      return fc.string({ unit, minLength: spec.minLength, maxLength: spec.maxLength });
    }
    case 'tokens':
      return fc
        .array(fc.constantFrom(...spec.tokens), { minLength: spec.minCount, maxLength: spec.maxCount })
        .map((tokens) => tokens.join(''));
    case 'template':
      return fc
        .tuple(...spec.parts.map((part) => ('text' in part ? fc.constant(part.text) : arbitraryOf(part.slot).map((value) => padded(value, part.pad)))))
        .map((parts) => parts.join(''));
    case 'date':
      return fc.date({ min: new Date(spec.min), max: new Date(spec.max), noInvalidDate: true });
    case 'bytes':
      return fc
        .array(element(spec.type), { minLength: spec.minLength, maxLength: spec.maxLength })
        .map((values) => decode({ $: 'bytes', type: spec.type, values: values.map(encode) }));
    case 'array':
      return fc.array(arbitraryOf(spec.item), { minLength: spec.minLength, maxLength: spec.maxLength });
    case 'tuple':
      return fc.tuple(...spec.items.map(arbitraryOf));
    case 'record':
      return fc.record(Object.fromEntries(spec.fields.map((field) => [field.key, arbitraryOf(field.spec)])), {
        requiredKeys: spec.fields.filter((field) => !field.optional).map((field) => field.key),
      });
    case 'oneOf':
      return fc.oneof(...spec.options.map(arbitraryOf));
    case 'nullable':
      return fc.option(arbitraryOf(spec.spec), { nil: spec.empty === 'null' ? null : undefined });
  }
}
