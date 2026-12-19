// What is analysed first and what is left out. Files: test files are not read, and at most 60 source files are. Functions
// get the run slots in this order: plain utilities, then React components and hooks, then request handlers. Components
// and handlers need a framework, a request or env to mean anything, so they rarely run here.
import type { FunctionPair, PrFile } from '@unsaid/core';

/** A changed file discovery does not read, and why. */
export interface Skipped {
  path: string;
  reason: string;
}

/** Most changed source files read per pull request: each is two or more requests, and discovery must finish in seconds. */
export const MAX_FILES = 60;
const SOURCE = /\.(ts|tsx|js|jsx|mjs)$/;
const TEST = /(^|\/)(__tests__|__mocks__|__fixtures__)\/|\.(test|spec|stories)\.[^/]+$/;

/** The files discovery reads: no test files, and the first `MAX_FILES` source files, plain modules before `.tsx`/`.jsx` ones. */
export function filesToRead(files: PrFile[]): { read: PrFile[]; skipped: Skipped[] } {
  const source = files.filter((file) => SOURCE.test(file.path) && !file.path.endsWith('.d.ts'));
  const tests = source.filter((file) => TEST.test(file.path));
  const rest = source.filter((file) => !TEST.test(file.path)).sort((a, b) => Number(/x$/.test(a.path)) - Number(/x$/.test(b.path)));
  const over = rest.slice(MAX_FILES);
  return {
    read: rest.slice(0, MAX_FILES),
    skipped: [
      ...tests.map((file) => ({ path: file.path, reason: 'test file' })),
      ...over.map((file) => ({ path: file.path, reason: `over the limit of ${MAX_FILES} changed source files` })),
    ],
  };
}

const HTTP = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

/** 0 a plain function, 1 a React component or hook, 2 a request handler. Read from the name and the file only. */
function kind(pair: FunctionPair): number {
  const path = (pair.new ?? pair.old)?.path ?? '';
  if (HTTP.has(pair.name) || /(^|\/)(route|middleware)\.[cm]?[jt]sx?$|(^|\/)pages\/api\//.test(path)) return 2;
  if (/^use[A-Z]/.test(pair.name) || (/\.[jt]sx$/.test(path) && /^[A-Z]/.test(pair.name))) return 1;
  return 0;
}

/** The pairs in run order: plain functions first, then components, then handlers; inside each, own text changed (tier 1) first, then by id. */
export function runOrder(pairs: FunctionPair[]): FunctionPair[] {
  return [...pairs].sort((a, b) => kind(a) - kind(b) || a.tier - b.tier || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
