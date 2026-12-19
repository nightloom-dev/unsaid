/**
 * The Worker runtime. The bundler puts it first in every side's script, so its top level runs before the module under
 * test: it fixes the surroundings (`freeze.ts`), then waits for `register` with the requested exports.
 *
 * Protocol with the frame (`frame.js`), on a private `MessageChannel` whose port is handed over before the module under
 * test is evaluated, so that code cannot reach it (the global `postMessage` is a trap; the frame ignores the global channel):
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
import { afterCall, beforeCall, blockedBy, install, reach, reachedInCall } from './freeze.ts';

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
  addEventListener(type: string, listener: (event: { error?: unknown; preventDefault(): void }) => void): void;
};
const stringify = JSON.stringify;
let exports: Record<string, Fn> | null = null;

/** One outcome as text the frame accepts. */
function pack(outcome: Outcome): string {
  try {
    const text = stringify(outcome);
    if (typeof text === 'string' && text.length <= OUTCOME_CHARS) return text;
  } catch {
    // A value JSON cannot hold: the stand-in below.
  }
  return stringify(OVERSIZE);
}

/** How a thrown value ends a call: `blocked` when it shows a reach for a cut-off API, otherwise `throw`. */
function thrown(value: unknown): Outcome {
  try {
    if (value instanceof Error) {
      const [name, message] = [String(value.name), String(value.message)];
      const reason = blockedBy(name, message);
      return reason ? { kind: 'blocked', reason } : { kind: 'throw', name, message };
    }
    return { kind: 'throw', name: 'Thrown', message: show(encode(value)) };
  } catch {
    return { kind: 'throw', name: 'Thrown', message: 'a value that cannot be shown' };
  }
}

async function callOne(fn: Fn, args: Encoded[]): Promise<Outcome> {
  beforeCall(RANDOM_SEED);
  let outcome: Outcome;
  try {
    outcome = { kind: 'return', value: encode(await fn(...args.map((arg) => decode(arg)))) };
  } catch (error) {
    outcome = thrown(error);
  }
  afterCall();
  const reason = reachedInCall();
  return reason ? { kind: 'blocked', reason } : outcome;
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
  event.preventDefault();
  if (exports !== null) return;
  exports = {};
  const reason = reachedInCall();
  send(['failed', pack(reason ? { kind: 'blocked', reason } : thrown(event.error))]);
});
scope.addEventListener('unhandledrejection', (event) => event.preventDefault());

port1.onmessage = async (event: MessageEvent<CallMessage>) => {
  const { id, name, batch } = event.data;
  const fn = exports?.[name];
  for (const args of batch) {
    const outcome: Outcome = typeof fn === 'function' ? await callOne(fn, args) : { kind: 'throw', name: 'TypeError', message: `${name} is not a function` };
    send([id, pack(outcome)]);
  }
};

/** Called by the bundle's entry after the module evaluated, with the requested exports by name. */
export function register(table: Record<string, unknown>): void {
  exports = table as Record<string, Fn>;
  send(['ready', stringify(Object.keys(table))]);
}
