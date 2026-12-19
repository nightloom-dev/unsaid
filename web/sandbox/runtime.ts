/**
 * The Worker runtime. The bundler puts it first in every side's script, so its top level runs before the module under
 * test: it fixes the surroundings (`freeze.ts`), then waits for `register` with the requested exports.
 *
 * Protocol with the frame (`frame.js`):
 * - Worker → frame, once: `{ ready: true, exports }` after the module evaluated, or `{ ready: true, failure }` when it threw.
 * - frame → Worker: `{ id, name, batch }`; Worker → frame: one `{ id, outcome }` per input, in order, so the frame can time each call.
 * Arguments arrive as codec `Encoded` values and are decoded fresh for every call; results are encoded here, inside the
 * Worker, so the host compares canonical values and never holds an object made by the code under test.
 */
import { decode, encode, show } from '@unsaid/codec';
import type { Encoded } from '@unsaid/codec';
import type { Outcome } from '@unsaid/core';
import { RANDOM_SEED, RUN_ENV } from './env.ts';
import { afterCall, beforeCall, blockedBy, install, reachedInCall } from './freeze.ts';

/** A message from the frame: run these inputs through one export, one after another. */
export interface CallMessage {
  id: number;
  name: string;
  batch: Encoded[][];
}
/** A message to the frame. */
export type WorkerMessage = { ready: true; exports: string[] } | { ready: true; failure: Outcome } | { id: number; outcome: Outcome };

type Fn = (...args: unknown[]) => unknown;
const scope = globalThis as unknown as {
  postMessage(message: WorkerMessage): void;
  addEventListener(type: string, listener: (event: { data?: unknown; error?: unknown; preventDefault(): void }) => void): void;
};
const post = scope.postMessage.bind(scope);
let exports: Record<string, Fn> | null = null;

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

// An error that escapes the module's evaluation is its outcome for every call; later stray errors are not the frame's concern.
scope.addEventListener('error', (event) => {
  event.preventDefault();
  if (exports !== null) return;
  exports = {};
  const reason = reachedInCall();
  post({ ready: true, failure: reason ? { kind: 'blocked', reason } : thrown(event.error) });
});
scope.addEventListener('unhandledrejection', (event) => event.preventDefault());

scope.addEventListener('message', async (event) => {
  const { id, name, batch } = event.data as CallMessage;
  const fn = exports?.[name];
  for (const args of batch) {
    const outcome: Outcome = typeof fn === 'function' ? await callOne(fn, args) : { kind: 'throw', name: 'TypeError', message: `${name} is not a function` };
    post({ id, outcome });
  }
});

/** Called by the bundle's entry after the module evaluated, with the requested exports by name. */
export function register(table: Record<string, unknown>): void {
  exports = table as Record<string, Fn>;
  post({ ready: true, exports: Object.keys(table) });
}
