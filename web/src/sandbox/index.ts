/**
 * The core's `Executor` over the sandbox: a hidden `<iframe sandbox="allow-scripts">` (opaque origin, no storage of
 * ours) whose only script is `web/sandbox/frame.js`, allowed by hash. Its policy has `default-src 'none'` and no
 * `connect-src`, so neither the frame nor its blob: Workers can reach the network (INV-2). One Worker per side runs
 * the bundled script; the frame times every call and replaces a Worker after a timeout. Outcomes cross as JSON text of
 * bounded size and are parsed and checked here (`outcome.ts`), so code under test cannot hand the page a huge or
 * shared-reference object; it cannot post on the runtime's channel at all (see `runtime.ts`).
 */
import type { Encoded } from '@unsaid/codec';
import type { Executor, FunctionPair, Outcome, Side } from '@unsaid/core';
import { BATCH_CHARS, OUTCOME_CHARS, RUN_ENV, START_MS } from '../../sandbox/env.ts';
import FRAME from '../../sandbox/frame.js?raw';
import type { CallMessage } from '../../sandbox/runtime.ts';
import type { Built } from '../bundle/index.ts';
import { frameDocument } from './csp.ts';
import { parseOutcome } from './outcome.ts';

export { frameCsp } from './csp.ts';

/** What the frame answers. Outcomes are JSON text, parsed and checked here. */
type Reply = { id: number; outcomes?: unknown[]; refused?: unknown };
/** What the host asks the frame to run; the frame adds a random id per batch. */
type CallRequest = Omit<CallMessage, 'id'> & { op: 'call'; side: Side; timeoutMs: number };

/** Time the frame needs to answer before the host calls the sandbox lost. */
const HELLO_MS = 10_000;

/**
 * Starts a sandbox frame with one Worker per side and gives the core's `Executor` over it. `pairs` say which export
 * each `functionId` is on each side. A side whose module throws while it loads answers that outcome for every input.
 */
export async function createExecutor(old: Built, next: Built, pairs: FunctionPair[], opts: { callTimeoutMs: number }): Promise<Executor> {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.title = 'Unsaid sandbox';
  iframe.tabIndex = -1;
  iframe.style.display = 'none';
  iframe.srcdoc = await frameDocument(FRAME);

  const { port1, port2 } = new MessageChannel();
  const pending = new Map<number, { resolve: (reply: Reply) => void; reject: (error: Error) => void }>();
  let nextId = 1;
  let disposed = false;
  port1.onmessage = (event: MessageEvent<Reply>) => {
    const waiter = pending.get(event.data?.id);
    pending.delete(event.data?.id);
    waiter?.resolve(event.data);
  };
  /** One request to the frame; rejects as "sandbox lost" when no answer comes within `ms`. */
  const ask = (message: object, ms: number, id = nextId++): Promise<Reply> =>
    new Promise((resolve, reject) => {
      if (disposed) return reject(new Error('the sandbox was disposed'));
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('sandbox lost: the frame stopped answering'));
      }, ms);
      const settle = (fn: () => void) => (clearTimeout(timer), fn());
      pending.set(id, { resolve: (reply) => settle(() => resolve(reply)), reject: (error) => settle(() => reject(error)) });
      if (id !== 0) port1.postMessage({ ...message, id });
    });

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const waiter of pending.values()) waiter.reject(new Error('the sandbox was disposed'));
    pending.clear();
    port1.close();
    iframe.remove();
  };

  try {
    const hello = ask({}, HELLO_MS, 0);
    iframe.addEventListener('load', () => iframe.contentWindow?.postMessage('init', '*', [port2]), { once: true });
    document.body.append(iframe);
    const { refused } = await hello;
    if (refused !== undefined) throw new Error(`the sandbox refused to run: ${String(refused)}`);
    const limits = { outcome: OUTCOME_CHARS, batch: BATCH_CHARS };
    const load = (side: Side, built: Built) => ask({ op: 'load', side, code: built.code, startMs: START_MS, limits }, START_MS + HELLO_MS);
    await Promise.all([load('old', old), load('new', next)]);
  } catch (error) {
    dispose();
    throw error;
  }

  const names = new Map(pairs.map((pair) => [pair.id, { old: pair.old?.exportName, new: pair.new?.exportName }]));
  return {
    env: () => Promise.resolve(RUN_ENV),
    async call(side: Side, functionId: string, batch: Encoded[][]): Promise<Outcome[]> {
      const name = names.get(functionId)?.[side];
      if (name === undefined) throw new Error(`the sandbox has no ${side} side for ${functionId}`);
      if (batch.length === 0) return [];
      const request: CallRequest = { op: 'call', side, name, batch, timeoutMs: opts.callTimeoutMs };
      // Every call, two timed-out ones replaced (frame.js MAX_TIMEOUTS), one start, and slack for the messages.
      const reply = await ask(request, (batch.length + 2) * opts.callTimeoutMs + START_MS + HELLO_MS);
      if (!Array.isArray(reply.outcomes) || reply.outcomes.length !== batch.length) throw new Error('sandbox lost: a malformed answer');
      return reply.outcomes.map(parseOutcome);
    },
    dispose,
  };
}
