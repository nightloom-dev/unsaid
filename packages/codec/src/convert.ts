import { MAX_DEPTH, MAX_NODES, TYPED, inCanonicalOrder, isTagged, sortedEntries } from './encoded.ts';
import type { Encoded, Tagged } from './encoded.ts';

/** Encodes any JavaScript value. Never throws: what it cannot carry becomes an `unsupported` tag in place. */
export function encode(value: unknown): Encoded {
  const open = new Set<object>();
  let nodes = 0;
  const unsupported = (what: string): Tagged => ({ $: 'unsupported', what });

  const number = (n: number): Encoded => {
    if (Number.isNaN(n)) return { $: 'nan' };
    if (!Number.isFinite(n)) return { $: n > 0 ? 'inf' : '-inf' };
    return Object.is(n, -0) ? { $: '-0' } : n;
  };

  const plain = (o: object, depth: number): { [key: string]: Encoded } =>
    Object.fromEntries(
      sortedEntries(o as { [key: string]: unknown }).map(([key, item]) => [
        key.startsWith('$') ? `$${key}` : key,
        walk(item, depth),
      ]),
    );

  const object = (o: object, depth: number): Encoded => {
    const tag = Object.prototype.toString.call(o).slice(8, -1);
    const fits = (size: number): boolean => size <= MAX_NODES - nodes;
    if (Array.isArray(o)) {
      // Array.from visits holes, so a sparse array comes out dense with `undefined` in the holes.
      return fits(o.length) ? Array.from(o, (item: unknown) => walk(item, depth)) : unsupported('too-large');
    }
    if (o instanceof Date) {
      const time = o.getTime();
      return { $: 'date', iso: Number.isNaN(time) ? null : new Date(time).toISOString() };
    }
    if (o instanceof RegExp) return { $: 'regexp', source: o.source, flags: o.flags };
    if (o instanceof Error) return { $: 'error', name: String(o.name), message: String(o.message) };
    if (o instanceof Map) {
      if (!fits(o.size * 2)) return unsupported('too-large');
      const entries = Array.from(o, ([key, item]): [Encoded, Encoded] => [walk(key, depth), walk(item, depth)]);
      return { $: 'map', entries: inCanonicalOrder(entries) };
    }
    if (o instanceof Set) {
      if (!fits(o.size)) return unsupported('too-large');
      return { $: 'set', values: inCanonicalOrder(Array.from(o, (item) => walk(item, depth))) };
    }
    if (o instanceof ArrayBuffer) {
      if (!fits(o.byteLength)) return unsupported('too-large');
      return { $: 'bytes', type: 'ArrayBuffer', values: Array.from(new Uint8Array(o)) };
    }
    if (Object.hasOwn(TYPED, tag)) {
      const type = tag as keyof typeof TYPED;
      if (!(o instanceof TYPED[type])) return unsupported(tag);
      if (!fits(o.length)) return unsupported('too-large');
      return { $: 'bytes', type, values: Array.from<number | bigint, Encoded>(o, (item) => walk(item, depth)) };
    }
    if (tag !== 'Object') return unsupported(tag);
    const proto: unknown = Object.getPrototypeOf(o);
    if (proto === null || proto === Object.prototype) return plain(o, depth);
    return { $: 'instance', name: String(o.constructor?.name || 'Object'), props: plain(o, depth) };
  };

  const walk = (v: unknown, depth: number): Encoded => {
    if (++nodes > MAX_NODES) return unsupported('too-large');
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
    if (v === undefined) return { $: 'undefined' };
    if (typeof v === 'number') return number(v);
    if (typeof v === 'bigint') return { $: 'bigint', value: v.toString() };
    if (typeof v !== 'object') return unsupported(typeof v);
    if (open.has(v)) return unsupported('cycle');
    if (depth >= MAX_DEPTH) return unsupported('too-deep');
    open.add(v);
    try {
      return object(v, depth + 1);
    } catch {
      return unsupported('threw');
    } finally {
      open.delete(v);
    }
  };

  return walk(value, 0);
}

function decodeTagged(t: Tagged): unknown {
  switch (t.$) {
    case 'undefined':
    case 'unsupported':
      return undefined;
    case 'nan':
      return Number.NaN;
    case 'inf':
      return Number.POSITIVE_INFINITY;
    case '-inf':
      return Number.NEGATIVE_INFINITY;
    case '-0':
      return -0;
    case 'bigint':
      return BigInt(t.value);
    case 'date':
      return new Date(t.iso ?? Number.NaN);
    case 'map':
      return new Map(t.entries.map(([key, item]) => [decode(key), decode(item)]));
    case 'set':
      return new Set(t.values.map(decode));
    case 'bytes': {
      const values = t.values.map(decode);
      if (t.type === 'ArrayBuffer') return Uint8Array.from(values as number[]).buffer;
      if (t.type === 'BigInt64Array' || t.type === 'BigUint64Array') return TYPED[t.type].from(values as bigint[]);
      return TYPED[t.type].from(values as number[]);
    }
    case 'regexp':
      return new RegExp(t.source, t.flags);
    case 'error':
      return Object.assign(new Error(t.message), { name: t.name });
    case 'instance':
      return decode(t.props);
  }
}

/** Rebuilds a JavaScript value. Never throws. `unsupported` and anything that cannot be rebuilt become `undefined`; an `instance` becomes a plain object. */
export function decode(e: Encoded): unknown {
  if (e === null || typeof e !== 'object') return e;
  if (Array.isArray(e)) return e.map(decode);
  if (!isTagged(e)) {
    return Object.fromEntries(
      Object.entries(e).map(([key, item]) => [key.startsWith('$$') ? key.slice(1) : key, decode(item)]),
    );
  }
  try {
    return decodeTagged(e);
  } catch {
    return undefined;
  }
}
