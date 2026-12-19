/** The encoded form, its shape check and its equality. */

/** The typed array constructors the `bytes` tag can rebuild, by name. */
export const TYPED = {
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

/** Plain code-unit order, the same in every locale. */
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
export const sortedEntries = <T>(o: { [key: string]: T }): [string, T][] =>
  Object.entries(o).sort(([a], [b]) => byText(a, b));
export const inCanonicalOrder = <T extends Encoded>(items: T[]): T[] =>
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
