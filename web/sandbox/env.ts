/** The fixed surroundings of every sandbox Worker. The host reports them as `Executor.env()`; the runtime enforces them. */
import type { CannotRunCode, RunEnv } from '@unsaid/core';

export const RUN_ENV: RunEnv = {
  /** Local time inside the Worker is UTC, whatever the visitor's zone. */
  timeZone: 'UTC',
  /** The default locale of `Intl` and of every `toLocale*` call inside the Worker. */
  locale: 'en-US',
  /** `Date.now()` for the whole run: 2026-01-01T00:00:00Z. */
  frozenNow: Date.UTC(2026, 0, 1),
};

/** `Math.random` and `crypto.getRandomValues` restart from this state before every call. */
export const RANDOM_SEED = 0x2f6b1d3a;

/** Most milliseconds a Worker may take to evaluate its module and report ready. */
export const START_MS = 5000;

/** Most characters of one outcome as JSON text, and of all outcomes of one batch. Past them an outcome is `OVERSIZE`. */
export const OUTCOME_CHARS = 256 * 1024;
export const BATCH_CHARS = 4 * 1024 * 1024;

/**
 * Everything a `blocked` outcome can name, by code: the traps (`freeze.ts`, `runtime.ts`) and the errors `blockedBy`
 * reads. The host accepts a `blocked` outcome with nothing else, so code under test cannot put its own text there.
 */
export const BLOCKED: { readonly [code in CannotRunCode]?: readonly string[] } = {
  network: ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'WebTransport', 'dynamic import'],
  dom: ['location', 'postMessage', 'onmessage', 'document', 'window', 'localStorage', 'sessionStorage', 'history', 'alert'],
  database: ['indexedDB'],
  eval: ['eval'],
  'node-builtin': ['process', 'require', 'Buffer', '__dirname', '__filename', 'global'],
};

/** Stands in for an outcome that is too large, or that is not a well-formed outcome. */
export const OVERSIZE = { kind: 'throw', name: 'Sandbox', message: 'outcome too large or malformed' } as const;
