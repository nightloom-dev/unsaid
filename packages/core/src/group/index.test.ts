import { encode } from '../../../codec/src/index.ts';
import { describe, expect, it } from 'vitest';
import type { Example, Outcome } from '../run.ts';
import { group, signature } from './index.ts';

const back = (value: unknown): Outcome => ({ kind: 'return', value: encode(value) });
const thrown = (message: string): Outcome => ({ kind: 'throw', name: 'RangeError', message });
const example = (args: unknown[], old: Outcome, next: Outcome): Example => ({ args: args.map(encode), old, new: next, specIds: [] });

describe('signature', () => {
  it('names the kind of change and the first place where the results differ', () => {
    const cases: [Outcome, Outcome, string | null][] = [
      [back([1, 2]), back([1, 2]), null],
      [back(1), thrown('no'), 'now-throws $'],
      [thrown('no'), back(1), 'no-longer-throws $'],
      [thrown('empty list'), thrown('list is empty'), 'error-changed $'],
      [back(1), { kind: 'timeout' }, 'timeout-changed $'],
      [back('1'), back(1), 'type-changed $'],
      [back(-0), back(0), 'number-changed $'],
      [back([1, 2]), back([1, 2, 3]), 'length-changed $'],
      [back([1, 2]), back([2, 1]), 'order-changed $'],
      [back(['a', 'b,c']), back(['a,b', 'c']), 'text-changed $[]'],
      [back(new Uint8Array([163, 255])), back(new Uint8Array([164, 255])), 'number-changed $[]'],
      [back([{ total: 1, 'per item': [1] }]), back([{ total: 1, 'per item': [2] }]), 'number-changed $[]["per item"][]'],
      [back({ a: 1 }), back({ b: 1 }), 'value-changed $'],
      [back(new Date(Number.NaN)), back(new Date(0)), 'value-changed $'],
    ];
    for (const [old, next, expected] of cases) {
      const found = signature(old, next);
      expect(found && `${found.kind} ${found.path}`).toBe(expected);
    }
  });
});

describe('group', () => {
  // AC-13: an average that now truncates instead of rounding, and that now throws on an empty list.
  const examples = [
    example([[1, 2]], back(2), back(1)),
    example([[]], back(0), thrown('empty list')),
    example([[0.5, 2.5, 3]], back(2), back(1)),
    example([[-3]], back(-3), back(-3)),
    example([[7, 8]], back(8), back(7)),
  ];

  it('makes one group per signature with counts, the smallest example as minimal, largest group first', () => {
    const groups = group('avg', examples, ['list']);
    expect(groups.map((g) => [g.kind, g.path, g.count, g.examples.length])).toStrictEqual([
      ['number-changed', '$', 3, 3],
      ['now-throws', '$', 1, 1],
    ]);
    expect(groups[0]?.minimal).toBe(examples[0]);
    expect(groups[0]?.holds).toStrictEqual([]);
    expect(groups[1]?.holds).toStrictEqual(['list is empty']);
    expect(groups.map((g) => g.id)).toStrictEqual(group('avg', [...examples].reverse(), ['list']).map((g) => g.id));
    expect(groups.every((g) => /^[0-9a-f]{8}$/.test(g.id) && g.functionId === 'avg')).toBe(true);
    expect(group('other', examples, ['list'])[0]?.id).not.toBe(groups[0]?.id);
  });

  it('finds properties that hold for every example of a group', () => {
    const lines = ['a,"b', '",', '"""x'].map((line) => example([line, 2.5], back([line]), back([])));
    expect(group('split', lines, ['line', 'n'])[0]?.holds).toStrictEqual(['line has an odd count of "', 'n is not an integer']);
  });
});
