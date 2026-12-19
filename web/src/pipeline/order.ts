// Which changed functions get the run slots first: plain utilities, then React components and hooks, then request
// handlers. Components and handlers need a framework, a request or env to mean anything, so they rarely run here.
import type { FunctionPair } from '@unsaid/core';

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
