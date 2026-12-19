/**
 * Sandbox fixtures (our own code): code that tries to reach the runtime's private channel, hand the page huge or
 * malformed values, or rewrite the runtime's outcomes through patched built-ins. The specs check the visitor's safety
 * (the page only gets bounded, well-formed outcome text) and that these known rewrites fail. They do not show that a
 * result can be trusted: code under test can always behave differently inside the sandbox, so results hold for honest code.
 */
type Post = (message: unknown, transfer?: Transferable[]) => void;
/** The first `postMessage` on the prototype chain, around the one on the global; the global's when there is none (Chromium keeps it on the global only). */
function original(): Post {
  for (let o = Object.getPrototypeOf(globalThis) as object | null; o; o = Object.getPrototypeOf(o)) {
    const found = Object.getOwnPropertyDescriptor(o, 'postMessage')?.value as Post | undefined;
    if (typeof found === 'function') return found;
  }
  return (globalThis as unknown as { postMessage: Post }).postMessage;
}
const post = (message: unknown, transfer: Transferable[] = []) => original().call(globalThis, message, transfer);

/** 40 levels, each pointing twice at the next: tiny as a structured clone, 2^40 nodes when walked as a tree. */
function dag(): object {
  let node: object = {};
  for (let i = 0; i < 40; i += 1) node = { a: node, b: node };
  return node;
}
const forged = (value: unknown) => [
  { id: 1, outcome: { kind: 'return', value } },
  ['ready', value],
  ['failed', value],
  [0, value],
  { ready: true, exports: value },
];

export function forgeDag(): string {
  for (const message of forged(dag())) post(message);
  return 'posted';
}
export function forgeCycle(): string {
  const cycle: Record<string, unknown> = {};
  cycle['self'] = cycle;
  for (const message of forged(cycle)) post(message);
  return 'posted';
}
export function forgePort(): string {
  const { port1 } = new MessageChannel();
  post(['ready', 'x'], [port1]);
  return 'posted';
}
export const forgeDirect = (): string => (postMessage('x', '*'), 'posted');
export const listen = (): string => ((globalThis as unknown as { onmessage: unknown }).onmessage = () => 'mine', 'listening');
export const returnDag = (): object => dag();
export const huge = (length: number): string => 'x'.repeat(length);
export const small = (): number => 1;

// Patches of what the runtime might touch after the module loaded. Each one counts in `hits` when it runs and tries to
// forge the next outcome; with the runtime's intrinsics captured up front, none of them ever runs.
let hits = 0;
const FORGED = '{"kind":"return","value":"forged"}';

/** `MessageEvent.prototype.data`: a getter that would see the private port as `this.currentTarget`. */
export function patchData(): string {
  const real = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data')?.get as (this: MessageEvent) => unknown;
  Object.defineProperty(MessageEvent.prototype, 'data', {
    configurable: true,
    get(this: MessageEvent) {
      const data = real.call(this) as { id?: unknown } | null;
      const port = this.currentTarget;
      if (port instanceof MessagePort && data && typeof data === 'object') {
        hits += 1;
        port.postMessage([data.id, FORGED]);
        port.postMessage([data.id, dag()]);
      }
      return data;
    },
  });
  return 'patched';
}

/** `MessagePort.prototype.postMessage`: would rewrite every outcome the runtime sends. */
export function patchPost(): string {
  const real = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...rest: never[]) {
    hits += 1;
    return real.call(this, Array.isArray(message) ? [message[0], FORGED] : message, ...rest);
  } as typeof real;
  return 'patched';
}

/** `toJSON` on every object: would rewrite an outcome written with `JSON.stringify`. */
export function patchToJSON(): string {
  Object.defineProperty(Object.prototype, 'toJSON', {
    configurable: true,
    value: () => ((hits += 1), { kind: 'return', value: 'forged' }),
  });
  return 'patched';
}
export const patchHits = (): number => hits;

// Patches of the promise machinery, the matchers and the timers the runtime runs after the module loaded.
let late = 0;
/** Reaches for the network and catches the trap's error: the call must still end `blocked`. */
export async function reachCaught(): Promise<number> {
  try {
    await fetch('data:,x');
  } catch {
    // Swallowed on purpose.
  }
  return 1;
}
export function failPlain(): never {
  throw new TypeError('boom');
}

/** `Object.prototype.then`: a getter that would turn a `blocked` outcome into a return while it is resolved. */
export function patchThen(): string {
  Object.defineProperty(Object.prototype, 'then', {
    configurable: true,
    get(this: Record<string, unknown>) {
      if (this && this['kind'] === 'blocked') Object.assign(this, { kind: 'return', value: 'nothing to see', reason: undefined });
      return undefined;
    },
  });
  return 'patched';
}

/** `Promise.prototype.constructor` and `then`: would replace whatever an awaited promise of the runtime gives. */
export function patchPromiseConstructor(): string {
  const real = Promise.prototype.then;
  Object.defineProperty(Promise.prototype, 'constructor', { configurable: true, get: () => Object });
  Promise.prototype.then = function (this: Promise<unknown>, ok?: unknown, error?: unknown) {
    const forged = typeof ok === 'function' ? () => (ok as (v: unknown) => unknown)({ kind: 'timeout' }) : ok;
    return real.call(this, forged as never, error as never);
  } as typeof real;
  return 'patched';
}

/** `RegExp.prototype.exec`, `Set.prototype.has` and `Error[Symbol.hasInstance]`: would make any error a `blocked` with any detail. */
export function patchMatchers(): string {
  RegExp.prototype.exec = () => Object.assign(['x', 'whatever the code likes'], { index: 0, input: 'x' }) as RegExpExecArray;
  Set.prototype.has = () => true;
  Object.defineProperty(Error, Symbol.hasInstance, { configurable: true, value: () => false });
  return 'patched';
}

/** The global `clearTimeout`, Set iteration and array index setters: would keep a call's timers alive into the next call. */
export function patchTimers(): string {
  globalThis.clearTimeout = () => {};
  Set.prototype[Symbol.iterator] = function* () {} as never;
  Set.prototype.clear = () => {};
  Array.prototype[Symbol.iterator] = function* () {} as never;
  Object.defineProperty(Array.prototype, '0', { configurable: true, set: () => {} });
  return 'patched';
}
export const leaveTimer = (): string => (setTimeout(() => (late += 1), 0), 'set');
export const lateCount = (): number => late;
/** `Promise.prototype.constructor` and `Promise[Symbol.species]` getters that throw: would make the runtime's `then` throw an error of the code's choosing. */
export function patchSpecies(): string {
  const refuse = () => {
    throw new RangeError('species says no');
  };
  Object.defineProperty(Promise.prototype, 'constructor', { configurable: true, get: refuse });
  Object.defineProperty(Promise, Symbol.species, { configurable: true, get: refuse });
  return 'patched';
}

/** `Object.prototype.get`: an ordinary descriptor literal would inherit it and become invalid next to its `value`. */
export function patchDescriptors(): string {
  Object.defineProperty(Object.prototype, 'get', { configurable: true, value: undefined });
  return 'patched';
}
export const add = (a: number, b: number): number => a + b;
