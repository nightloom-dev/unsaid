import { describe, expect, it } from 'vitest';
import { canonical, decode, encode, isTagged, same, show } from './index.ts';
import type { Encoded } from './index.ts';

const viaJson = (e: Encoded): Encoded => JSON.parse(JSON.stringify(e)) as Encoded;

class Point {
  x: number;
  y: number;
  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }
}

/** A small seeded generator (mulberry32), so the property loop is the same on every run. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomValue(next: () => number, depth: number): unknown {
  const int = (max: number): number => Math.floor(next() * max);
  const text = (): string => Array.from({ length: int(6) }, () => 'a$"\\,é\n_0'.charAt(int(9))).join('');
  const many = (): unknown[] => Array.from({ length: int(4) }, () => randomValue(next, depth + 1));
  const leaves: (() => unknown)[] = [
    () => null,
    () => undefined,
    () => next() < 0.5,
    () => int(2000) - 1000,
    () => (next() - 0.5) * 1e6,
    () => [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0, 0][int(5)],
    text,
    () => BigInt(int(1e9)) * BigInt(int(1e9)) - 5n,
    () => new Date(next() < 0.2 ? Number.NaN : int(4e12) - 2e12),
    () => new RegExp(['a+', '\\d', 'x|y'][int(3)] ?? 'a', ['', 'g', 'iu'][int(3)] ?? ''),
    () => new RangeError(text()),
    () => Uint8Array.from({ length: int(5) }, () => int(256)),
    () => Float64Array.from({ length: int(3) }, () => (next() < 0.3 ? Number.NaN : next())),
  ];
  const branches: (() => unknown)[] = [
    many,
    () => Object.fromEntries(many().map((item) => [text(), item])),
    () => new Map(many().map((item) => [randomValue(next, depth + 1), item])),
    () => new Set(many()),
    () => new Point(int(10), int(10)),
  ];
  const pool = depth >= 4 ? leaves : [...leaves, ...branches, ...branches];
  return (pool[int(pool.length)] ?? leaves[0])?.();
}

/** The same value written in another order: keys reversed, map entries and set values reversed. */
function reordered(e: Encoded): Encoded {
  if (e === null || typeof e !== 'object') return e;
  if (Array.isArray(e)) return e.map(reordered);
  if (isTagged(e) && e.$ === 'map') {
    return { $: 'map', entries: e.entries.map(([k, v]): [Encoded, Encoded] => [reordered(k), reordered(v)]).reverse() };
  }
  if (isTagged(e) && e.$ === 'set') return { $: 'set', values: e.values.map(reordered).reverse() };
  return Object.fromEntries(
    Object.entries(e)
      .reverse()
      .map(([key, item]) => [key, reordered(item)]),
  );
}

describe('properties over random values', () => {
  it('holds for 400 seeded values', () => {
    const next = seeded(20261219);
    for (let i = 0; i < 400; i += 1) {
      const value = randomValue(next, 0);
      const e = encode(value);
      // The encoded form is plain JSON.
      expect(viaJson(e)).toStrictEqual(e);
      // Encoding is deterministic and its JSON text is already canonical.
      expect(JSON.stringify(encode(value))).toBe(JSON.stringify(e));
      // Decoding and encoding again gives the same value (instances come back as plain objects).
      const again = encode(decode(e));
      if (!JSON.stringify(e).includes('"instance"')) expect(canonical(again)).toBe(canonical(e));
      expect(same(encode(decode(again)), again)).toBe(true);
      // Order of writing does not matter; a real change does.
      expect(same(reordered(e), e)).toBe(true);
      expect(same([e, 0], [e, { $: '-0' }])).toBe(false);
      expect(typeof show(e)).toBe('string');
    }
  });
});
