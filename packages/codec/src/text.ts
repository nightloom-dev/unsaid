import { SHOW_ITEMS, isTagged } from './encoded.ts';
import type { Encoded } from './encoded.ts';

const list = <T>(items: T[], render: (item: T) => string): string => {
  const shown = items.slice(0, SHOW_ITEMS).map(render).join(', ');
  return items.length > SHOW_ITEMS ? `${shown}, … ${items.length - SHOW_ITEMS} more` : shown;
};
const braces = (inner: string): string => (inner === '' ? '{}' : `{ ${inner} }`);
const rawKey = (key: string): string => (key.startsWith('$$') ? key.slice(1) : key);
const showKey = (key: string): string => (/^[A-Za-z_$][\w$]*$/.test(rawKey(key)) ? rawKey(key) : JSON.stringify(rawKey(key)));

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

const ERRORS = ['Error', 'EvalError', 'RangeError', 'ReferenceError', 'SyntaxError', 'TypeError', 'URIError'];
const sourceKey = (key: string): string => {
  const raw = rawKey(key);
  if (raw === '__proto__') return '["__proto__"]';
  return /^[A-Za-z_$][\w$]*$/.test(raw) ? raw : JSON.stringify(raw);
};

/** A JavaScript expression that evaluates to `decode(e)`, in full: for "copy as test" and the flag text. An `instance` is written as a plain object and `unsupported` as `undefined`. */
export function toSource(e: Encoded): string {
  if (typeof e === 'string') return JSON.stringify(e);
  if (e === null || typeof e !== 'object') return String(e);
  const each = (items: Encoded[]): string => items.map(toSource).join(', ');
  if (Array.isArray(e)) return `[${each(e)}]`;
  if (!isTagged(e)) {
    return braces(
      Object.entries(e)
        .map(([key, item]) => `${sourceKey(key)}: ${toSource(item)}`)
        .join(', '),
    );
  }
  switch (e.$) {
    case 'undefined':
    case 'unsupported':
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
      return e.iso === null ? 'new Date(NaN)' : `new Date(${JSON.stringify(e.iso)})`;
    case 'map':
      return `new Map([${each(e.entries)}])`;
    case 'set':
      return `new Set([${each(e.values)}])`;
    case 'bytes':
      return e.type === 'ArrayBuffer' ? `new Uint8Array([${each(e.values)}]).buffer` : `new ${e.type}([${each(e.values)}])`;
    case 'regexp':
      return `new RegExp(${JSON.stringify(e.source)}, ${JSON.stringify(e.flags)})`;
    case 'error':
      return ERRORS.includes(e.name)
        ? `new ${e.name}(${JSON.stringify(e.message)})`
        : `Object.assign(new Error(${JSON.stringify(e.message)}), { name: ${JSON.stringify(e.name)} })`;
    case 'instance':
      return toSource(e.props);
  }
}
