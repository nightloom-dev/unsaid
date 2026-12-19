/// <reference types="vite/client" />
// The page the engine specs drive: the real bundler, the real sandbox and the core, on window.engine. Served by the
// web dev server under /@fs/, so it is never part of the built app.
import * as core from '@unsaid/core';
import * as codec from '@unsaid/codec';
import { build } from '../../web/src/bundle/index.ts';
import FRAME from '../../web/sandbox/frame.js?raw';
import { frameCsp, frameDocument } from '../../web/src/sandbox/csp.ts';
import { createExecutor } from '../../web/src/sandbox/index.ts';

/** Opens the frame alone under `policy` and resolves with its hello: `{ id: 0 }`, or `{ id: 0, refused }`. */
async function frameHello(policy: (hash: string) => string): Promise<unknown> {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.srcdoc = await frameDocument(FRAME, policy);
  const { port1, port2 } = new MessageChannel();
  const hello = new Promise((resolve) => (port1.onmessage = (e) => resolve(e.data)));
  iframe.addEventListener('load', () => iframe.contentWindow?.postMessage('init', '*', [port2]), { once: true });
  document.body.append(iframe);
  try {
    return await hello;
  } finally {
    iframe.remove();
  }
}

const engine = { core, codec, build, createExecutor, frameCsp, frameHello };
declare global {
  interface Window {
    engine: typeof engine;
  }
}
window.engine = engine;
