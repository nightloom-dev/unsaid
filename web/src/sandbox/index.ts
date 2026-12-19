/**
 * The core's `Executor` over the sandbox: a hidden `<iframe sandbox="allow-scripts">` (opaque origin, no storage of
 * ours) whose only script is `web/sandbox/frame.js`, allowed by hash. Its policy has `default-src 'none'` and no
 * `connect-src`, so neither the frame nor its blob: Workers can reach the network (INV-2). One Worker per side runs
 * the bundled script; the frame times every call and replaces a Worker after a timeout.
 */
import type { Encoded } from '@unsaid/codec';
import type { Executor, FunctionPair, Outcome, Side } from '@unsaid/core';
import { RUN_ENV, START_MS } from '../../sandbox/env.ts';
import FRAME from '../../sandbox/frame.js?raw';
import type { WorkerMessage } from '../../sandbox/runtime.ts';
import type { Built } from '../bundle/index.ts';

/** The policy of the sandbox frame for a frame script with this base64 SHA-256. Blob Workers inherit it. */
export function frameCsp(scriptHash: string): string {
  return `default-src 'none'; script-src 'sha256-${scriptHash}'; worker-src blob:`;
}

/** The whole frame document. Its policy comes first, before any script. */
export async function frameDocument(): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(FRAME));
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${frameCsp(hash)}"><script>${FRAME}</script>`;
}

type Reply = { id: number; outcomes?: Outcome[] } & Partial<Extract<WorkerMessage, { ready: true }>>;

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
  iframe.srcdoc = await frameDocument();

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
  const ask = (message: Record<string, unknown>, ms: number, id = nextId++): Promise<Reply> =>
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
    await hello;
    const load = (side: Side, built: Built) => ask({ op: 'load', side, code: built.code, startMs: START_MS }, START_MS + HELLO_MS);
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
      const reply = await ask({ op: 'call', side, name, batch, timeoutMs: opts.callTimeoutMs }, batch.length * (opts.callTimeoutMs + START_MS) + HELLO_MS);
      if (!Array.isArray(reply.outcomes) || reply.outcomes.length !== batch.length) throw new Error('sandbox lost: a malformed answer');
      return reply.outcomes;
    },
    dispose,
  };
}
