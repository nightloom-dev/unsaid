import type { Draw } from '../domains/index.ts';

/** Most steps one shrink takes; each step keeps one smaller candidate. */
const MAX_SHRINK_STEPS = 60;

/**
 * Walks from `start` to a local minimum: at each step it takes the first smaller candidate that `firstKept` accepts
 * (it returns the index of that candidate, or -1), and stops when none is accepted or after `MAX_SHRINK_STEPS` steps.
 * Deterministic when `firstKept` is.
 */
export async function shrink(start: Draw, firstKept: (candidates: Draw[]) => Promise<number>): Promise<Draw> {
  let current = start;
  for (let step = 0; step < MAX_SHRINK_STEPS; step += 1) {
    const candidates = current.smaller();
    const next = candidates.length === 0 ? undefined : candidates[await firstKept(candidates)];
    if (next === undefined) break;
    current = next;
  }
  return current;
}
