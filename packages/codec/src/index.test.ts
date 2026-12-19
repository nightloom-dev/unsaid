import { describe, expect, it } from 'vitest';
import { MAX_DEPTH, MAX_NODES, SHOW_ITEMS, canonical, decode, encode, isTagged, same, show } from './index.ts';
import type { Encoded } from './index.ts';

const viaJson = (e: Encoded): Encoded => JSON.parse(JSON.stringify(e)) as Encoded;
const roundTrip = (value: unknown): unknown => decode(viaJson(encode(value)));
const sameValue = (a: unknown, b: unknown): boolean => same(encode(a), encode(b));

class Point {
  x: number;
  y: number;
  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }
}

describe('encode', () => {
  it('leaves JSON values as they are', () => {
    const value = { name: 'a', list: [1, 2.5, 'x', true, null], nested: { ok: false } };
    expect(encode(value)).toStrictEqual(value);
  });

  it('writes each non-JSON value as its tagged form', () => {
    expect(encode(undefined)).toStrictEqual({ $: 'undefined' });
    expect(encode(Number.NaN)).toStrictEqual({ $: 'nan' });
    expect(encode(Number.POSITIVE_INFINITY)).toStrictEqual({ $: 'inf' });
    expect(encode(Number.NEGATIVE_INFINITY)).toStrictEqual({ $: '-inf' });
    expect(encode(-0)).toStrictEqual({ $: '-0' });
    expect(encode(-12345678901234567890n)).toStrictEqual({ $: 'bigint', value: '-12345678901234567890' });
    expect(encode(new Date(Date.UTC(2024, 2, 1)))).toStrictEqual({ $: 'date', iso: '2024-03-01T00:00:00.000Z' });
    expect(encode(new Date(Number.NaN))).toStrictEqual({ $: 'date', iso: null });
    expect(encode(/a+b/gi)).toStrictEqual({ $: 'regexp', source: 'a+b', flags: 'gi' });
    expect(encode(new RangeError('too far'))).toStrictEqual({ $: 'error', name: 'RangeError', message: 'too far' });
    expect(encode(new Uint8Array([100, 100, 100, 255]))).toStrictEqual({
      $: 'bytes',
      type: 'Uint8Array',
      values: [100, 100, 100, 255],
    });
    expect(encode(new Float64Array([1.5, Number.NaN, -0]))).toStrictEqual({
      $: 'bytes',
      type: 'Float64Array',
      values: [1.5, { $: 'nan' }, { $: '-0' }],
    });
    expect(encode(new BigInt64Array([-5n]))).toStrictEqual({
      $: 'bytes',
      type: 'BigInt64Array',
      values: [{ $: 'bigint', value: '-5' }],
    });
    expect(encode(new Uint8Array([1, 2]).buffer)).toStrictEqual({ $: 'bytes', type: 'ArrayBuffer', values: [1, 2] });
    expect(encode(new Point(1, 2))).toStrictEqual({ $: 'instance', name: 'Point', props: { x: 1, y: 2 } });
  });

  it('puts map entries and set values in canonical order', () => {
    expect(
      encode(
        new Map([
          ['b', 1],
          ['a', 2],
        ]),
      ),
    ).toStrictEqual({
      $: 'map',
      entries: [
        ['a', 2],
        ['b', 1],
      ],
    });
    expect(encode(new Set([3, 1, 2]))).toStrictEqual({ $: 'set', values: [1, 2, 3] });
  });

  it('gives the same JSON text whatever order the keys were written in', () => {
    const a = encode({ b: 1, a: { d: [1], c: 2 }, 10: 'x', 9: 'y' });
    const b = encode({ 9: 'y', a: { c: 2, d: [1] }, 10: 'x', b: 1 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('keeps undefined in objects and fills the holes of a sparse array', () => {
    expect(encode({ a: undefined })).toStrictEqual({ a: { $: 'undefined' } });
    expect(encode([1, , 3])).toStrictEqual([1, { $: 'undefined' }, 3]);
    expect(encode(new Array(2))).toStrictEqual([{ $: 'undefined' }, { $: 'undefined' }]);
  });

  it('escapes keys that start with $ so a plain object is never read as a tag', () => {
    const tricky = { $: 'date', iso: null, $$: 1, $ref: 'x', ['__proto__']: 2 };
    expect(encode(tricky)).toStrictEqual({ $$: 'date', iso: null, $$$: 1, $$ref: 'x', ['__proto__']: 2 });
    const back = roundTrip(tricky);
    expect(back).toStrictEqual(tricky);
    expect(back).not.toBeInstanceOf(Date);
    expect(Object.getPrototypeOf(back)).toBe(Object.prototype);
  });

  it('marks a cycle where it closes and encodes a shared object twice', () => {
    const loop: { name: string; self?: unknown; list: unknown[] } = { name: 'a', list: [] };
    loop.self = loop;
    loop.list.push(loop);
    expect(encode(loop)).toStrictEqual({
      list: [{ $: 'unsupported', what: 'cycle' }],
      name: 'a',
      self: { $: 'unsupported', what: 'cycle' },
    });
    const shared = { n: 1 };
    expect(encode([shared, shared])).toStrictEqual([{ n: 1 }, { n: 1 }]);
  });

  it('never throws: what it cannot carry becomes an unsupported tag', () => {
    const what = (value: unknown): unknown => {
      const e = encode(value);
      return isTagged(e) && e.$ === 'unsupported' ? e.what : e;
    };
    expect(what(() => 1)).toBe('function');
    expect(what(Symbol('s'))).toBe('symbol');
    expect(what(Promise.resolve(1))).toBe('Promise');
    expect(what(new WeakMap())).toBe('WeakMap');
    expect(what(new Uint8Array(MAX_NODES + 1))).toBe('too-large');
    expect(what(new Array(MAX_NODES + 1))).toBe('too-large');
    const trap = {
      get boom(): number {
        throw new Error('no');
      },
    };
    expect(encode({ ok: 1, trap })).toStrictEqual({ ok: 1, trap: { $: 'unsupported', what: 'threw' } });

    let deep: unknown[] = [];
    for (let i = 0; i < MAX_DEPTH + 5; i += 1) deep = [deep];
    expect(JSON.stringify(encode(deep))).toContain('too-deep');
  });
});

describe('decode', () => {
  it('rebuilds every tagged form', () => {
    expect(roundTrip(undefined)).toBeUndefined();
    expect(roundTrip(Number.NaN)).toBeNaN();
    expect(roundTrip(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(roundTrip(Number.NEGATIVE_INFINITY)).toBe(Number.NEGATIVE_INFINITY);
    expect(Object.is(roundTrip(-0), -0)).toBe(true);
    expect(roundTrip(2n ** 80n)).toBe(2n ** 80n);
    expect(roundTrip(new Date(86_400_000))).toStrictEqual(new Date(86_400_000));
    expect((roundTrip(new Date(Number.NaN)) as Date).getTime()).toBeNaN();
    expect(roundTrip(new Map([[{ k: 1 }, [1, 2]]]))).toStrictEqual(new Map([[{ k: 1 }, [1, 2]]]));
    expect(roundTrip(new Set(['a', 1]))).toStrictEqual(new Set([1, 'a']));
    expect(roundTrip(new Uint8ClampedArray([0, 255]))).toStrictEqual(new Uint8ClampedArray([0, 255]));
    expect(roundTrip(new Float32Array([0.5, Number.NaN]))).toStrictEqual(new Float32Array([0.5, Number.NaN]));
    expect(roundTrip(new BigUint64Array([7n]))).toStrictEqual(new BigUint64Array([7n]));
    expect(new Uint8Array(roundTrip(new Uint8Array([9, 8]).buffer) as ArrayBuffer)).toStrictEqual(
      new Uint8Array([9, 8]),
    );
    expect(roundTrip(/x/u)).toStrictEqual(/x/u);
    const error = roundTrip(new TypeError('bad')) as Error;
    expect([error instanceof Error, error.name, error.message]).toStrictEqual([true, 'TypeError', 'bad']);
    expect(roundTrip(new Point(1, 2))).toStrictEqual({ x: 1, y: 2 });
    expect(roundTrip([() => 1])).toStrictEqual([undefined]);
  });

  it('never throws on tagged forms that are malformed or cannot be rebuilt', () => {
    expect(decode({ $: 'regexp', source: '(', flags: '' })).toBeUndefined();
    expect(decode({ $: 'bytes', type: 'BigInt64Array', values: [1.5] })).toBeUndefined();
    expect(decode({ $: 'map' })).toStrictEqual({ $: 'map' });
    expect(decode({ $: 'bigint', value: '12x' })).toStrictEqual({ $: 'bigint', value: '12x' });
    expect(decode({ $: 'no-such-tag' })).toStrictEqual({ $: 'no-such-tag' });
    expect(isTagged({ $: 'bytes', type: 'constructor', values: [] })).toBe(false);
  });
});

describe('same', () => {
  it('tells apart the values JSON would merge', () => {
    expect(sameValue(0, -0)).toBe(false);
    expect(sameValue(Number.NaN, Number.NaN)).toBe(true);
    expect(sameValue(Number.NaN, null)).toBe(false);
    expect(sameValue([undefined], [null])).toBe(false);
    expect(sameValue({ a: undefined }, {})).toBe(false);
    expect(sameValue(1, 1n)).toBe(false);
    expect(sameValue(1, '1')).toBe(false);
    expect(sameValue(new Date(Number.NaN), new Date(Number.NaN))).toBe(true);
    expect(sameValue(new Date(Number.NaN), new Date(0))).toBe(false);
    expect(sameValue(new Date(0), '1970-01-01T00:00:00.000Z')).toBe(false);
    expect(sameValue(new Uint8Array([1]), new Uint8ClampedArray([1]))).toBe(false);
    expect(sameValue(new Uint8Array([1]), [1])).toBe(false);
    expect(sameValue(new Uint8Array([163]), new Uint8Array([164]))).toBe(false);
    expect(sameValue(new Map([['a', 1]]), { a: 1 })).toBe(false);
    expect(sameValue(new Set([1]), [1])).toBe(false);
    expect(sameValue(/a/g, /a/)).toBe(false);
    expect(sameValue(new Error('x'), new TypeError('x'))).toBe(false);
    expect(sameValue(new Error('x'), new Error('x'))).toBe(true);
    expect(sameValue(new Point(1, 2), { x: 1, y: 2 })).toBe(false);
    expect(sameValue(['a', 'b,c'], ['a,b', 'c'])).toBe(false);
  });

  it('treats a hole as undefined and ignores key, map and set order', () => {
    expect(sameValue([1, , 3], [1, undefined, 3])).toBe(true);
    expect(sameValue({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(sameValue(new Set([1, 2]), new Set([2, 1]))).toBe(true);
    expect(
      sameValue(
        new Map([
          [1, 'x'],
          [2, 'y'],
        ]),
        new Map([
          [2, 'y'],
          [1, 'x'],
        ]),
      ),
    ).toBe(true);
    expect(sameValue([1, 2], [2, 1])).toBe(false);
  });

  it('compares hand-written values that are not in canonical order', () => {
    const a: Encoded = { b: 1, a: { $: 'set', values: [2, 1] } };
    const b: Encoded = { a: { $: 'set', values: [1, 2] }, b: 1 };
    expect(same(a, b)).toBe(true);
    expect(canonical(a)).toBe('{"a":{"$":"set","values":[1,2]},"b":1}');
  });
});

describe('show', () => {
  it('prints values the way a console does, with their own marks', () => {
    expect(show(encode('say "hi"\n'))).toBe('"say \\"hi\\"\\n"');
    expect(show(encode([undefined, null, Number.NaN, -0, Number.NEGATIVE_INFINITY, 10n]))).toBe(
      '[undefined, null, NaN, -0, -Infinity, 10n]',
    );
    expect(show(encode({ a: 1, 'b c': [true], $x: {} }))).toBe('{ $x: {}, a: 1, "b c": [true] }');
    expect(show(encode(new Date(Number.NaN)))).toBe('Invalid Date');
    expect(show(encode(new Date(0)))).toBe('Date(1970-01-01T00:00:00.000Z)');
    expect(show(encode(new Map([['k', 1]])))).toBe('Map { "k" => 1 }');
    expect(show(encode(new Set()))).toBe('Set {}');
    expect(show(encode(new Uint8Array([163, 255])))).toBe('Uint8Array [163, 255]');
    expect(show(encode(/a\/b/g))).toBe('/a\\/b/g');
    expect(show(encode(new RangeError('too far')))).toBe('RangeError: too far');
    expect(show(encode(new Point(1, 2)))).toBe('Point { x: 1, y: 2 }');
    expect(show(encode(() => 1))).toBe('<function>');
  });

  it('cuts a long collection and says how much is left', () => {
    const text = show(encode(Array.from({ length: SHOW_ITEMS + 7 }, (_, i) => i)));
    expect(text.startsWith('[0, 1, 2, ')).toBe(true);
    expect(text.endsWith(`, ${SHOW_ITEMS - 1}, … 7 more]`)).toBe(true);
  });
});
