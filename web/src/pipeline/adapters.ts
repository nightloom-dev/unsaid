// The real adapters of the architecture map arrive with stream B: web/src/github (loadSnapshot, reader),
// web/src/bundle (build) and web/src/sandbox (createExecutor). Until they are merged, the path stops with this message.
import type { Adapters, Built } from './analyse.ts';

const pending = () => Promise.reject(new Error('Running pull requests arrives with the GitHub reader, bundler and sandbox'));

export const adapters: Adapters<Built> = {
  loadSnapshot: pending,
  reader: () => pending,
  build: pending,
  createExecutor: pending,
  fetch: (input, init) => fetch(input, init),
  now: () => performance.now(),
};
