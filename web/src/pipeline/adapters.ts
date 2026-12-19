// The real adapters of the architecture map: web/src/github (loadSnapshot, reader), web/src/bundle (build) and
// web/src/sandbox (createExecutor), plus the network and the clock.
import { build } from '../bundle/index.ts';
import type { Built } from '../bundle/index.ts';
import { loadSnapshot, reader } from '../github/index.ts';
import { createExecutor } from '../sandbox/index.ts';
import type { Adapters } from './analyse.ts';

export const adapters: Adapters<Built> = {
  loadSnapshot: (ref) => loadSnapshot(ref),
  reader: (snapshot) => reader(snapshot),
  build: (side, snapshot, path, exportNames, read) => build(side, snapshot, path, exportNames, read),
  createExecutor,
  fetch: (input, init) => fetch(input, init),
  now: () => performance.now(),
};
