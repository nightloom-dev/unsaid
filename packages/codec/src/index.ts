/**
 * Values as canonical JSON. An `Encoded` value is plain JSON, so it can cross a
 * `postMessage` boundary, sit in a gallery file and be compared as text.
 * Pure: no network, no DOM, no Node built-ins, no clock, no randomness.
 */

const TYPED = {
  Int8Array,
  Uint8Array,
  Uint8ClampedArray,
  Int16Array,
  Uint16Array,
  Int32Array,
  Uint32Array,
  Float32Array,
  Float64Array,
  BigInt64Array,
  BigUint64Array,
};

/** Name of a binary container the `bytes` tag can carry: `ArrayBuffer` or a typed array. */
export type BytesType = 'ArrayBuffer' | keyof typeof TYPED;

/** A value JSON cannot hold, written as an object whose `$` key names its form. */
export type Tagged =
  | { $: 'undefined' }
  | { $: 'nan' }
  | { $: 'inf' }
  | { $: '-inf' }
  | { $: '-0' }
  /** `value` is the decimal text of the integer, with a leading `-` when negative. */
  | { $: 'bigint'; value: string }
  /** `iso` is `Date.prototype.toISOString()`; `null` is an Invalid Date. */
  | { $: 'date'; iso: string | null }
  /** Entries in canonical order, not insertion order. */
  | { $: 'map'; entries: [Encoded, Encoded][] }
  /** Values in canonical order, not insertion order. */
  | { $: 'set'; values: Encoded[] }
  /** One element per array item (per byte for an `ArrayBuffer`); elements are encoded numbers or bigints. */
  | { $: 'bytes'; type: BytesType; values: Encoded[] }
  | { $: 'regexp'; source: string; flags: string }
  /** An `Error` object used as a value: only its name and message are kept. */
  | { $: 'error'; name: string; message: string }
  /** An object with its own class: constructor name plus own enumerable properties (an encoded plain object). */
  | { $: 'instance'; name: string; props: { [key: string]: Encoded } }
  /** A value the codec does not carry; `what` says why: `function`, `symbol`, `cycle`, `too-deep`, `too-large`, `threw`, or a class tag such as `Promise`. */
  | { $: 'unsupported'; what: string };

/** A JSON value. A plain object never has a key `$`: its keys that start with `$` are stored with one more `$`. */
export type Encoded = null | boolean | number | string | Encoded[] | { [key: string]: Encoded } | Tagged;

/** Nesting depth after which `encode` writes `unsupported: too-deep`. */
export const MAX_DEPTH = 100;
/** Number of nodes after which `encode` writes `unsupported: too-large` for the rest. */
export const MAX_NODES = 100_000;
/** Number of items `show` prints for one collection before it writes "… N more". */
export const SHOW_ITEMS = 50;

const isText = (e: Encoded | undefined): boolean => typeof e === 'string';
const isList = (e: Encoded | undefined): e is Encoded[] => Array.isArray(e);
const isRecord = (e: Encoded | undefined): boolean => typeof e === 'object' && e !== null && !Array.isArray(e);

const SHAPES: Record<Tagged['$'], (t: { [key: string]: Encoded }) => boolean> = {
  undefined: () => true,
  nan: () => true,
  inf: () => true,
  '-inf': () => true,
  '-0': () => true,
  bigint: (t) => typeof t['value'] === 'string' && /^-?\d+$/.test(t['value']),
  date: (t) => t['iso'] === null || isText(t['iso']),
  map: (t) => isList(t['entries']) && t['entries'].every((pair) => isList(pair) && pair.length === 2),
  set: (t) => isList(t['values']),
  bytes: (t) =>
    typeof t['type'] === 'string' &&
    (t['type'] === 'ArrayBuffer' || Object.hasOwn(TYPED, t['type'])) &&
    isList(t['values']),
  regexp: (t) => isText(t['source']) && isText(t['flags']),
  error: (t) => isText(t['name']) && isText(t['message']),
  instance: (t) => isText(t['name']) && isRecord(t['props']),
  unsupported: (t) => isText(t['what']),
};

/** True when `e` is a well-formed tagged form. A malformed one counts as a plain object, so every reader is safe after this check. */
export function isTagged(e: Encoded): e is Tagged {
  if (typeof e !== 'object' || e === null || Array.isArray(e)) return false;
  const tag = e['$'];
  return typeof tag === 'string' && Object.hasOwn(SHAPES, tag) && SHAPES[tag as Tagged['$']](e);
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const sortedEntries = <T>(o: { [key: string]: T }): [string, T][] =>
  Object.entries(o).sort(([a], [b]) => byText(a, b));
const inCanonicalOrder = <T extends Encoded>(items: T[]): T[] =>
  items
    .map((item): [string, T] => [canonical(item), item])
    .sort(([a], [b]) => byText(a, b))
    .map(([, item]) => item);

/** The canonical text of a value: object keys sorted, map entries and set values sorted. Equal values give equal text, whatever order they were written in. */
export function canonical(e: Encoded): string {
  if (e === null || typeof e !== 'object') return JSON.stringify(e);
  if (Array.isArray(e)) return `[${e.map(canonical).join(',')}]`;
  if (isTagged(e) && e.$ === 'map') return `{"$":"map","entries":[${e.entries.map(canonical).sort(byText).join(',')}]}`;
  if (isTagged(e) && e.$ === 'set') return `{"$":"set","values":[${e.values.map(canonical).sort(byText).join(',')}]}`;
  return `{${sortedEntries(e)
    .map(([key, value]) => `${JSON.stringify(key)}:${canonical(value)}`)
    .join(',')}}`;
}

/** The equality of the differential run: strict on values (`-0` is not `0`, `NaN` is `NaN`, a missing key is not `undefined`), blind to key order and to map and set insertion order. */
export function same(a: Encoded, b: Encoded): boolean {
  return canonical(a) === canonical(b);
}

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

const list = <T>(items: T[], render: (item: T) => string): string => {
  const shown = items.slice(0, SHOW_ITEMS).map(render).join(', ');
  return items.length > SHOW_ITEMS ? `${shown}, … ${items.length - SHOW_ITEMS} more` : shown;
};
const braces = (inner: string): string => (inner === '' ? '{}' : `{ ${inner} }`);
const showKey = (key: string): string => {
  const raw = key.startsWith('$$') ? key.slice(1) : key;
  return /^[A-Za-z_$][\w$]*$/.test(raw) ? raw : JSON.stringify(raw);
};

/** One line of display text for a value, in the style of a console: strings keep quotes and escapes, long collections are cut after `SHOW_ITEMS` items. Not JavaScript source. */
export function show(e: Encoded): string {
  if (typeof e === 'string') return JSON.stringify(e);
  if (e === null || typeof e !== 'object') return String(e);
  if (Array.isArray(e)) return `[${list(e, show)}]`;
  if (!isTagged(e)) return braces(list(Object.entries(e), ([key, item]) => `${showKey(key)}: ${show(item)}`));
  switch (e.$) {
    case 'undefined':
      return 'undefined';
    case 'nan':
      return 'NaN';
    case 'inf':
      return 'Infinity';
    case '-inf':
      return '-Infinity';
    case '-0':
      return '-0';
    case 'bigint':
      return `${e.value}n`;
    case 'date':
      return e.iso === null ? 'Invalid Date' : `Date(${e.iso})`;
    case 'map':
      return `Map ${braces(list(e.entries, ([key, item]) => `${show(key)} => ${show(item)}`))}`;
    case 'set':
      return `Set ${braces(list(e.values, show))}`;
    case 'bytes':
      return `${e.type} [${list(e.values, show)}]`;
    case 'regexp':
      return `/${e.source}/${e.flags}`;
    case 'error':
      return e.message === '' ? e.name : `${e.name}: ${e.message}`;
    case 'instance':
      return `${e.name} ${show(e.props)}`;
    case 'unsupported':
      return `<${e.what}>`;
  }
}
