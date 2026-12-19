/**
 * The Worker runtime. The bundler puts it first in every side's script, so its top level runs before the module under
 * test: it fixes the surroundings (`freeze.ts`), then waits for `register` with the requested exports.
 *
 * Protocol with the frame (`frame.js`), on a private `MessageChannel` whose port is handed over before the module under
 * test is evaluated, so that code cannot reach it (the global `postMessage` is a trap; the frame ignores the global channel).
 * After that the runtime touches no prototype member or global the code under test could redefine: everything it uses on
 * the channel (`MessageEvent` data, `postMessage`, the JSON writer, `Object.keys`, ...) is captured here first, so a
 * patched getter never sees the port and a patched `toJSON` never sees an outcome.
 * - Worker → frame, once: `['ready', JSON of the export names]` after the module evaluated, or `['failed', JSON of an Outcome]`.
 * - frame → Worker: `{ id, name, batch }`; Worker → frame: one `[id, JSON of an Outcome]` per input, in order, so the frame
 *   can time each call. Every outcome is text of at most `OUTCOME_CHARS`; a larger one is sent as `OVERSIZE`.
 * Arguments arrive as codec `Encoded` values and are decoded fresh for every call; results are encoded here, inside the
 * Worker, so the host compares canonical values and never holds an object made by the code under test.
 */
import { decode, encode, show } from '@unsaid/codec';
import type { Encoded } from '@unsaid/codec';
import type { Outcome } from '@unsaid/core';
import { OUTCOME_CHARS, OVERSIZE, RANDOM_SEED, RUN_ENV } from './env.ts';
import { afterCall, beforeCall, blockedBy, defineOwn, install, own, reach, reachedInCall } from './freeze.ts';

/** A message from the frame on the private port: run these inputs through one export, one after another. */
export interface CallMessage {
  /** Random per batch. */
  id: string;
  name: string;
  batch: Encoded[][];
}

type Fn = (...args: unknown[]) => unknown;
const scope = globalThis as unknown as {
  postMessage(message: unknown, transfer: Transferable[]): void;
  addEventListener(type: string, listener: (event: Event) => void): void;
};

// Captured before the code under test runs. `uncurry(f)(self, ...args)` is `f.call(self, ...args)` without looking up
// `call` again; a getter is uncurried from its descriptor.
const { stringify } = JSON;
const { keys: keysOf, getOwnPropertyDescriptor: describe, getPrototypeOf: getPrototype } = Object;
const { isArray } = Array;
const { apply } = Reflect;
const toText = String;
const ErrorClass = Error;
const ERROR_PROTOTYPE = Error.prototype;
const uncurry = (fn: unknown) => Function.prototype.call.bind(fn as Fn) as (self: unknown, ...args: unknown[]) => unknown;
// The promise machinery. With an own `constructor` of undefined on the runtime's promise (see `callOne`), the captured
// `then` reads no `Promise.prototype.constructor` and no `Promise[Symbol.species]` of the code under test.
const PromiseClass = Promise;
const then = uncurry(Promise.prototype.then);
const dataOf = uncurry(describe(MessageEvent.prototype, 'data')?.get);
const errorOf = uncurry(describe(ErrorEvent.prototype, 'error')?.get);
const prevent = uncurry(Event.prototype.preventDefault);
let exports: Record<string, Fn> | null = null;

/** The stand-in text, made once now. */
const OVERSIZE_TEXT = stringify(OVERSIZE);
/** As deep as the host accepts (`outcome.ts`). */
const MAX_DEPTH = 128;
const TOO_LARGE = new ErrorClass('too large or malformed');

/**
 * A JSON value as text of at most `OUTCOME_CHARS`, or `OVERSIZE_TEXT`. Walks own enumerable properties with the
 * intrinsics captured above; `stringify` only ever sees a string, number or boolean, so no `toJSON` and no getter of
 * the code under test runs. Anything that is not plain JSON is malformed (codec values always are plain JSON).
 */
function pack(value: unknown): string {
  let out = '';
  const put = (text: string) => {
    out += text;
    if (out.length > OUTCOME_CHARS) throw TOO_LARGE;
  };
  const walk = (item: unknown, depth: number): void => {
    if (typeof item === 'string') {
      if (item.length > OUTCOME_CHARS) throw TOO_LARGE;
      return put(stringify(item));
    }
    if (typeof item === 'number' || typeof item === 'boolean') return put(stringify(item));
    if (item === null) return put('null');
    if (typeof item !== 'object' || depth >= MAX_DEPTH) throw TOO_LARGE;
    if (isArray(item)) {
      put('[');
      for (let i = 0; i < item.length; i += 1) {
        if (i > 0) put(',');
        walk(item[i], depth + 1);
      }
      return put(']');
    }
    const keys = keysOf(item);
    put('{');
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i] as string;
      put(`${i > 0 ? ',' : ''}${stringify(key)}:`);
      walk((item as Record<string, unknown>)[key], depth + 1);
    }
    put('}');
  };
  try {
    walk(value, 0);
    return out;
  } catch {
    return OVERSIZE_TEXT;
  }
}

/** `instanceof Error` without `Symbol.hasInstance`: the prototype chain against the captured `Error.prototype`. */
function isError(value: unknown): value is Error {
  for (let o = typeof value === 'object' && value !== null ? getPrototype(value) : null; o !== null; o = getPrototype(o)) {
    if (o === ERROR_PROTOTYPE) return true;
  }
  return false;
}

/** How a thrown value ends a call: `blocked` when it shows a reach for a cut-off API, otherwise `throw`. */
function thrown(value: unknown): Outcome {
  try {
    if (isError(value)) {
      // Two plain reads: array destructuring would go through an `Array.prototype[Symbol.iterator]` of the code under test.
      const name = toText(value.name);
      const message = toText(value.message);
      const reason = blockedBy(name, message);
      return reason ? { kind: 'blocked', reason } : { kind: 'throw', name, message };
    }
    return { kind: 'throw', name: 'Thrown', message: show(encode(value)) };
  } catch {
    return { kind: 'throw', name: 'Thrown', message: 'a value that cannot be shown' };
  }
}

/**
 * One call, ended through `done` with the outcome text. No `async` and no `await`: only the function's own result goes
 * through a promise, made by the captured class and watched with the captured `then`. That promise has an own
 * `constructor` of undefined, so `then` takes the plain Promise and never runs a `constructor` or species getter of the
 * code under test. The outcome is made and sent synchronously in the callback, so it never meets a `then` getter either.
 * The function's own result may be a thenable of its own; resolving it runs that code, which only shapes its own result.
 */
function callOne(fn: Fn, args: Encoded[], done: (text: string) => void): void {
  beforeCall(RANDOM_SEED);
  let settled = false;
  const finish = (outcome: Outcome) => {
    if (settled) return;
    settled = true;
    afterCall();
    const reason = reachedInCall();
    done(pack(reason ? { kind: 'blocked', reason } : outcome));
  };
  const ok = (value: unknown) => {
    let outcome: Outcome;
    try {
      outcome = { kind: 'return', value: encode(value) };
    } catch (error) {
      outcome = thrown(error);
    }
    finish(outcome);
  };
  try {
    const decoded: unknown[] = [];
    // Own properties through null-prototype descriptors: `decoded[i] = …` could run an `Array.prototype` setter.
    for (let i = 0; i < args.length; i += 1) defineOwn(decoded, i, own(decode(args[i] as Encoded)));
    const result = new PromiseClass((resolve) => resolve(apply(fn, undefined, decoded)));
    defineOwn(result, 'constructor', own(undefined));
    then(result, ok, (error: unknown) => finish(thrown(error)));
  } catch (error) {
    finish(thrown(error));
  }
}

install(RUN_ENV);
beforeCall(RANDOM_SEED);

// The private channel, before any code under test runs. Only this closure holds port1.
const { port1, port2 } = new MessageChannel();
scope.postMessage('unsaid:port', [port2]);
const send = port1.postMessage.bind(port1) as (message: [string, string]) => void;
// The global channel is the frame's no more: posting on it, or listening through `onmessage`, is a reach for the page.
Object.defineProperty(globalThis, 'postMessage', {
  configurable: true,
  writable: true,
  value: () => {
    throw reach('dom', 'postMessage');
  },
});
Object.defineProperty(globalThis, 'onmessage', {
  configurable: true,
  get: () => null,
  set: () => {
    throw reach('dom', 'onmessage');
  },
});

// An error that escapes the module's evaluation is its outcome for every call; later stray errors are not the frame's concern.
scope.addEventListener('error', (event) => {
  prevent(event);
  if (exports !== null) return;
  exports = {};
  const reason = reachedInCall();
  send(['failed', pack(reason ? { kind: 'blocked', reason } : thrown(errorOf(event)))]);
});
scope.addEventListener('unhandledrejection', (event) => prevent(event));

port1.onmessage = (event: MessageEvent<CallMessage>) => {
  // Through the captured getter: a redefined `MessageEvent.prototype.data` would get this event, and its port.
  const { id, name, batch } = dataOf(event) as CallMessage;
  const fn = exports?.[name];
  // The batch goes on from each call's callback, not from an `await`.
  const next = (i: number): void => {
    if (i >= batch.length) return;
    if (typeof fn !== 'function') {
      send([id, pack({ kind: 'throw', name: 'TypeError', message: `${name} is not a function` })]);
      return next(i + 1);
    }
    callOne(fn, batch[i] as Encoded[], (text) => {
      send([id, text]);
      next(i + 1);
    });
  };
  next(0);
};

/** Called by the bundle's entry after the module evaluated, with the requested exports by name. */
export function register(table: Record<string, unknown>): void {
  exports = table as Record<string, Fn>;
  send(['ready', pack(keysOf(table))]);
}
