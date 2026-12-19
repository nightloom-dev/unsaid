import { describe, expect, it } from 'vitest';
import { GENERATOR_LIMITS, generatorSpecSchema } from './inputs.ts';
import type { GeneratorSpec } from './inputs.ts';

const integer = (min: number, max: number): GeneratorSpec => ({ kind: 'integer', min, max });
const arrayOf = (item: GeneratorSpec, maxLength: number): GeneratorSpec => ({ kind: 'array', item, minLength: 0, maxLength });
const whyNot = (spec: unknown): string | null => {
  const result = generatorSpecSchema.safeParse(spec);
  return result.success ? null : (result.error.issues[0]?.message ?? 'invalid');
};

describe('generatorSpecSchema', () => {
  it('accepts the generators the hero functions need', () => {
    const specs: GeneratorSpec[] = [
      // A CSV line with any count of quote marks.
      { kind: 'tokens', tokens: ['"', ',', 'a', ' hail'], minCount: 0, maxCount: 12 },
      // An amount of money with cents.
      { kind: 'float', min: 0, max: 5000, decimals: 2 },
      // A date string that may name a day that does not exist.
      {
        kind: 'template',
        parts: [{ slot: integer(1990, 2030), pad: 4 }, { text: '-' }, { slot: integer(0, 14), pad: 2 }, { text: '-' }, { slot: integer(0, 33), pad: 2 }],
      },
      // Documents to group by a whole-number field, and the grouping spec itself.
      arrayOf({ kind: 'record', fields: [{ key: 'age', spec: integer(0, 5), optional: false }] }, 8),
      { kind: 'constant', value: { _id: '$age', n: { $$sum: 1 } } },
      // Pixels and a brightness step.
      { kind: 'bytes', type: 'Uint8Array', minLength: 0, maxLength: 16 },
      { kind: 'nullable', spec: { kind: 'string', minLength: 0, maxLength: 20, alphabet: null }, empty: 'undefined' },
      { kind: 'oneOf', options: [{ kind: 'boolean' }, { kind: 'date', min: '2024-01-01', max: '2024-12-31T23:59:59Z' }] },
      { kind: 'tuple', items: [{ kind: 'constant', value: { $: 'nan' } }, integer(-1, 1)] },
    ];
    for (const spec of specs) expect(generatorSpecSchema.parse(spec)).toStrictEqual(spec);
  });

  it('rejects what is outside the catalogue or its bounds', () => {
    expect(whyNot({ kind: 'script', code: 'x' })).not.toBeNull();
    expect(whyNot({ kind: 'boolean', extra: 1 })).not.toBeNull();
    expect(whyNot({ kind: 'integer', min: 0.5, max: 2 })).not.toBeNull();
    expect(whyNot({ kind: 'float', min: 0, max: Number.POSITIVE_INFINITY, decimals: 2 })).not.toBeNull();
    expect(whyNot(arrayOf({ kind: 'boolean' }, GENERATOR_LIMITS.arrayLength + 1))).not.toBeNull();
    expect(whyNot({ kind: 'string', minLength: 0, maxLength: GENERATOR_LIMITS.stringLength + 1, alphabet: null })).not.toBeNull();
    expect(whyNot(integer(5, 1))).toBe('min is above max');
    expect(whyNot({ kind: 'tuple', items: [{ kind: 'bytes', type: 'Uint8Array', minLength: 9, maxLength: 3 }] })).toBe(
      'minLength is above maxLength',
    );
    expect(whyNot({ kind: 'date', min: 'yesterday', max: '2024-01-01' })).toBe('min or max is not a date');
    expect(whyNot({ kind: 'constant', value: 'x'.repeat(GENERATOR_LIMITS.constantChars) })).toBe('constant is too large');
  });

  it('rejects a spec that nests too deep or could make too many values', () => {
    let deep: GeneratorSpec = { kind: 'boolean' };
    for (let i = 0; i < GENERATOR_LIMITS.depth; i += 1) deep = { kind: 'nullable', spec: deep, empty: 'null' };
    expect(whyNot(deep)).toContain('nested deeper');
    expect(whyNot(arrayOf(arrayOf(arrayOf({ kind: 'boolean' }, 50), 50), 50))).toContain('more than');
    expect(whyNot(arrayOf(arrayOf({ kind: 'boolean' }, 50), 50))).toBeNull();
  });
});
