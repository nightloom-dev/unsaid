/// <reference types="vite/client" />
// The page the engine specs drive: the real bundler, the real sandbox and the core, on window.engine. Served by the
// web dev server under /@fs/, so it is never part of the built app.
import * as core from '@unsaid/core';
import * as codec from '@unsaid/codec';
import { build } from '../../web/src/bundle/index.ts';
import { createExecutor } from '../../web/src/sandbox/index.ts';

const engine = { core, codec, build, createExecutor };
declare global {
  interface Window {
    engine: typeof engine;
  }
}
window.engine = engine;
