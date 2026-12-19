/**
 * Runs inside the sandbox Worker before the module under test is evaluated. It fixes everything a pure function could
 * read besides its arguments (clock, randomness, time zone, locale, timers) and traps the APIs the sandbox cuts off, so a
 * reach for them is reported as `blocked` instead of a plain error. The policy of the frame still blocks the network on
 * its own; the traps only name what was tried.
 */
import type { CannotRun, CannotRunCode } from '@unsaid/core';
import { BLOCKED } from './env.ts';

/** Thrown by a trap. The call ends `blocked` even when the code catches it. */
export class Blocked extends Error {
  override name = 'Blocked';
}

let reached: CannotRun | null = null;
let state = 0;
/** The timers made by the current call. An array walked by index, filled with own properties: no iterator or setter of the code under test is involved. */
let timers: number[] = [];
// Captured at load: `afterCall` runs after the module under test, which may have replaced them.
const realClear = clearTimeout;
export const defineOwn = Object.defineProperty;
/** A data property descriptor without a prototype: no `get`, `set` or `value` of `Object.prototype` is read into it. */
export const own = (value: unknown): PropertyDescriptor =>
  ({ __proto__: null, value, writable: true, enumerable: true, configurable: true }) as PropertyDescriptor;
const keepTimer = (id: number) => defineOwn(timers, timers.length, { value: id, writable: true, enumerable: true, configurable: true });
const scope = globalThis as unknown as Record<string, unknown>;

/** Records the first cut-off API of the current call and gives the error to throw. */
export function reach(code: CannotRunCode, detail: string): Blocked {
  reached ??= { code, detail };
  return new Blocked(`${detail} is not available in the sandbox`);
}

/** What the current call reached for, if anything. */
export const reachedInCall = (): CannotRun | null => reached;

/** Before every call: the same random stream, nothing reached. After every call: no timer left behind. */
export function beforeCall(seed: number): void {
  state = seed | 0;
  reached = null;
}
export function afterCall(): void {
  const ids = timers;
  timers = [];
  for (let i = 0; i < ids.length; i += 1) realClear(ids[i] as never);
}

/** mulberry32: a small seeded generator, the same on every browser. */
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const define = (target: object, key: string, descriptor: PropertyDescriptor) =>
  Object.defineProperty(target, key, { configurable: true, ...descriptor });

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number, width = 2) => String(n).padStart(width, '0');
/** Text that names its own offset or zone, or an ISO date without a time (which JavaScript reads as UTC anyway). */
const ZONED = /(?:Z|[+-]\d\d(?::?\d\d)?|\b(?:GMT|UTC|UT|[ECMP][SD]T))\s*(?:\([^)]*\))?$/i;
const DATE_ONLY = /^[+-]?\d{4,6}(?:-\d\d(?:-\d\d)?)?$/;
/** An ISO date and time without an offset: read as UTC exactly by adding `Z`. */
const ISO_LOCAL = /^[+-]?\d{4,6}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/;

/** Makes local time UTC: the constructor, parsing, getters, setters, text, and `Intl.DateTimeFormat`. */
function fixTimeZone(RealDate: DateConstructor, now: number, timeZone: string, locale: string): void {
  const proto = RealDate.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
  const real = { ...Object.fromEntries(Object.getOwnPropertyNames(proto).map((k) => [k, proto[k]])) } as typeof proto;
  const call = (name: string, date: Date, ...args: unknown[]) => (real[name] as (...a: unknown[]) => unknown).call(date, ...args);

  // Local wall-clock text → the same wall clock in UTC. ponytail: a non-ISO text inside a DST gap of the real zone shifts by the gap.
  const parse = (text: string): number => {
    const trimmed = text.trim();
    if (ISO_LOCAL.test(trimmed)) return RealDate.parse(`${trimmed}Z`);
    const time = RealDate.parse(text);
    if (Number.isNaN(time) || ZONED.test(trimmed) || DATE_ONLY.test(trimmed)) return time;
    const local = new RealDate(time);
    const out = new RealDate(0);
    out.setUTCFullYear(call('getFullYear', local) as number, call('getMonth', local) as number, call('getDate', local) as number);
    out.setUTCHours(call('getHours', local) as number, call('getMinutes', local) as number, call('getSeconds', local) as number, local.getMilliseconds());
    return out.getTime();
  };
  const dateText = (d: Date) => `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${pad(d.getUTCFullYear(), 4)}`;
  const timeText = (d: Date) => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} GMT+0000 (Coordinated Universal Time)`;
  const valid = (d: Date) => !Number.isNaN(d.getTime());

  const FrozenDate = function Date(this: unknown, ...args: unknown[]) {
    if (!new.target) return `${dateText(new RealDate(now))} ${timeText(new RealDate(now))}`;
    const [first] = args;
    const time = args.length === 0 ? now : args.length === 1 ? (typeof first === 'string' ? parse(first) : first) : RealDate.UTC(...(args as [number, number]));
    return Reflect.construct(RealDate, [time], new.target) as Date;
  } as unknown as DateConstructor;
  Object.defineProperties(FrozenDate, {
    prototype: { value: RealDate.prototype },
    now: { value: () => now, writable: true, configurable: true },
    parse: { value: (text: unknown) => parse(String(text)), writable: true, configurable: true },
    UTC: { value: RealDate.UTC, writable: true, configurable: true },
  });
  define(proto, 'constructor', { value: FrozenDate, writable: true });
  scope['Date'] = FrozenDate;

  for (const name of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds']) {
    define(proto, `get${name}`, { value: real[`getUTC${name}`], writable: true });
    if (name !== 'Day') define(proto, `set${name}`, { value: real[`setUTC${name}`], writable: true });
  }
  define(proto, 'getYear', { value: function (this: Date) { return this.getUTCFullYear() - 1900; }, writable: true });
  define(proto, 'getTimezoneOffset', { value: function (this: Date) { return valid(this) ? 0 : Number.NaN; }, writable: true });
  define(proto, 'toString', { value: function (this: Date) { return valid(this) ? `${dateText(this)} ${timeText(this)}` : 'Invalid Date'; }, writable: true });
  define(proto, 'toDateString', { value: function (this: Date) { return valid(this) ? dateText(this) : 'Invalid Date'; }, writable: true });
  define(proto, 'toTimeString', { value: function (this: Date) { return valid(this) ? timeText(this) : 'Invalid Date'; }, writable: true });
  const zoned = (options: unknown) => ({ ...(options as object), timeZone: (options as { timeZone?: string } | undefined)?.timeZone ?? timeZone });
  for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
    define(proto, name, { value: function (this: Date, locales?: unknown, options?: unknown) { return call(name, this, locales ?? locale, zoned(options)); }, writable: true });
  }

  // Intl: the fixed locale by default, and the fixed zone for date formats.
  const intl = Intl as unknown as Record<string, unknown>;
  for (const name of ['DateTimeFormat', 'NumberFormat', 'Collator', 'PluralRules', 'RelativeTimeFormat', 'ListFormat', 'DisplayNames', 'Segmenter', 'DurationFormat']) {
    const Real = intl[name] as (new (locales?: unknown, options?: unknown) => object) & { supportedLocalesOf?: unknown };
    if (typeof Real !== 'function') continue;
    const Fixed = function (locales?: unknown, options?: unknown) {
      return new Real(locales ?? locale, name === 'DateTimeFormat' ? zoned(options) : options);
    };
    Object.defineProperties(Fixed, { prototype: { value: Real.prototype }, name: { value: name }, supportedLocalesOf: { value: Real.supportedLocalesOf } });
    intl[name] = Fixed;
  }
  // `format()` and `formatToParts()` with no date read the clock: they get the frozen now instead.
  const dtf = (intl['DateTimeFormat'] as { prototype: Record<string, (...a: unknown[]) => unknown> }).prototype;
  const formatOf = Object.getOwnPropertyDescriptor(dtf, 'format')?.get;
  if (formatOf) {
    define(dtf, 'format', {
      get(this: object) {
        const format = formatOf.call(this) as (date?: unknown) => string;
        return (date?: unknown) => format(date === undefined ? now : date);
      },
    });
  }
  const toParts = dtf['formatToParts'];
  if (typeof toParts === 'function') {
    define(dtf, 'formatToParts', { writable: true, value: function (this: object, date?: unknown) { return toParts.call(this, date === undefined ? now : date); } });
  }
  const withLocale = (target: object, name: string, at: number) => {
    const fn = (target as Record<string, (...a: unknown[]) => unknown>)[name];
    if (typeof fn !== 'function') return;
    define(target, name, {
      writable: true,
      value: function (this: unknown, ...args: unknown[]) {
        args[at] ??= locale;
        return fn.apply(this, args);
      },
    });
  };
  withLocale(Number.prototype, 'toLocaleString', 0);
  withLocale(BigInt.prototype, 'toLocaleString', 0);
  withLocale(String.prototype, 'localeCompare', 1);
  withLocale(String.prototype, 'toLocaleUpperCase', 0);
  withLocale(String.prototype, 'toLocaleLowerCase', 0);
  const nav = scope['navigator'];
  if (typeof nav === 'object' && nav !== null) {
    define(nav, 'language', { get: () => locale });
    define(nav, 'languages', { get: () => [locale] });
  }
}

/** `Temporal.Now` reads the frozen clock in UTC; `toLocaleString` of Temporal values uses the fixed locale (and zone, for an instant). */
function fixTemporal(env: { frozenNow: number; timeZone: string; locale: string }): void {
  type Zoned = { toPlainDateTime(): unknown; toPlainDate(): unknown; toPlainTime(): unknown };
  const temporal = scope['Temporal'] as
    | (Record<string, { prototype: object }> & { Now: object; Instant: { fromEpochMilliseconds(ms: number): { toZonedDateTimeISO(tz: string): Zoned } } })
    | undefined;
  if (typeof temporal !== 'object' || temporal === null) return;
  const instant = () => temporal.Instant.fromEpochMilliseconds(env.frozenNow);
  const zoned = (tz?: string) => instant().toZonedDateTimeISO(tz ?? env.timeZone);
  const now: Record<string, (tz?: string) => unknown> = {
    instant,
    timeZoneId: () => env.timeZone,
    zonedDateTimeISO: zoned,
    plainDateTimeISO: (tz) => zoned(tz).toPlainDateTime(),
    plainDateISO: (tz) => zoned(tz).toPlainDate(),
    plainTimeISO: (tz) => zoned(tz).toPlainTime(),
  };
  for (const [name, fn] of Object.entries(now)) define(temporal.Now, name, { value: fn, writable: true });
  for (const name of ['Instant', 'ZonedDateTime', 'PlainDateTime', 'PlainDate', 'PlainTime', 'PlainYearMonth', 'PlainMonthDay', 'Duration']) {
    const proto = temporal[name]?.prototype as Record<string, (...a: unknown[]) => unknown> | undefined;
    const real = proto?.['toLocaleString'];
    if (!proto || typeof real !== 'function') continue;
    define(proto, 'toLocaleString', {
      writable: true,
      value: function (this: unknown, locales?: unknown, options?: unknown) {
        const zone = name === 'Instant' ? { timeZone: env.timeZone, ...(options as object) } : options;
        return real.call(this, locales ?? env.locale, zone);
      },
    });
  }
}

/** Installs everything. Called once, by the runtime, before the module under test is evaluated. */
export function install(env: { frozenNow: number; timeZone: string; locale: string }): void {
  fixTimeZone(Date, env.frozenNow, env.timeZone, env.locale);
  Math.random = random;
  const bytes = (view: ArrayBufferView) => {
    const out = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    for (let i = 0; i < out.length; i += 1) out[i] = Math.floor(random() * 256);
    return view;
  };
  // On the prototypes, so `Crypto.prototype.getRandomValues.call(crypto, …)` is the seeded stream too.
  const cryptoProto = Object.getPrototypeOf(crypto) as object;
  define(cryptoProto, 'getRandomValues', { value: bytes, writable: true });
  define(cryptoProto, 'randomUUID', {
    writable: true,
    value: () => {
      const b = bytes(new Uint8Array(16)) as Uint8Array;
      b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
      b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
      const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    },
  });
  const performanceProto = Object.getPrototypeOf(performance) as object;
  define(performanceProto, 'now', { value: () => 0, writable: true });
  define(performanceProto, 'timeOrigin', { get: () => env.frozenNow });
  // Other readings of the clock that are cheap to fix: a mark without a start time, and every event's time stamp.
  const mark = (performanceProto as Record<string, (...a: unknown[]) => unknown>)['mark'];
  if (typeof mark === 'function') {
    define(performanceProto, 'mark', { writable: true, value: function (this: unknown, name: unknown, options?: { startTime?: number }) { return mark.call(this, name, { ...options, startTime: options?.startTime ?? 0 }); } });
  }
  define(Event.prototype, 'timeStamp', { get: () => 0 });
  fixTemporal(env);

  // Timers live only as long as the call that made them.
  const [realTimeout, realInterval] = [setTimeout, setInterval];
  scope['setTimeout'] = (fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    const id = realTimeout(() => fn(...args), ms) as unknown as number;
    keepTimer(id);
    return id;
  };
  scope['setInterval'] = (fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    const id = realInterval(fn, ms, ...args) as unknown as number;
    keepTimer(id);
    return id;
  };

  // Traps: the network, and the few page APIs a Worker still has.
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'WebTransport']) {
    if (name in scope) define(scope, name, { writable: true, value: function () { throw reach('network', name); } });
  }
  define(scope, 'location', { get: () => { throw reach('dom', 'location'); } });
  define(scope, 'indexedDB', { get: () => { throw reach('database', 'indexedDB'); } });
}

const FAILED_IMPORT = /^(?:Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed)/;
const FAILED_FETCH = /^(?:Failed to fetch|NetworkError when attempting to fetch resource|Load failed)/;
const NOT_DEFINED = /^(\S+) is not defined$/;
const CANT_FIND = /^Can't find variable: (\S+)$/;
const DOM = new Set(BLOCKED.dom);
const NODE = new Set(BLOCKED['node-builtin']);
// Captured now: `blockedBy` runs after the module under test loaded, which may have redefined them.
const exec = Function.prototype.call.bind(RegExp.prototype.exec) as (pattern: RegExp, text: string) => RegExpExecArray | null;
const has = Function.prototype.call.bind(Set.prototype.has) as (set: Set<string>, item: string) => boolean;

/** A thrown error that means the code reached for something the sandbox does not have, read from its name and message. */
export function blockedBy(name: string, message: string): CannotRun | null {
  if (name === 'EvalError') return { code: 'eval', detail: 'eval' };
  // The same reach in every engine's words (Chromium, Firefox, WebKit), so a reason never depends on the visitor's browser.
  if (name === 'TypeError' && exec(FAILED_IMPORT, message) !== null) return { code: 'network', detail: 'dynamic import' };
  if (name === 'TypeError' && exec(FAILED_FETCH, message) !== null) return { code: 'network', detail: 'fetch' };
  const missing = name === 'ReferenceError' ? (exec(NOT_DEFINED, message) ?? exec(CANT_FIND, message))?.[1] : undefined;
  if (missing !== undefined && has(DOM, missing)) return { code: 'dom', detail: missing };
  if (missing !== undefined && has(NODE, missing)) return { code: 'node-builtin', detail: missing };
  return null;
}
