/** The fixed surroundings of every sandbox Worker. The host reports them as `Executor.env()`; the runtime enforces them. */
import type { RunEnv } from '@unsaid/core';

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
