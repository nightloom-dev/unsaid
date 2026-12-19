/**
 * The host's check of what comes out of the sandbox. Outcomes arrive as JSON text (so no shared references, cycles or
 * transferred objects can reach the main thread); this parses one and keeps it only when it is a well-formed `Outcome`.
 * Anything else, or anything past the size and depth limits, is the `OVERSIZE` outcome. Pure: no DOM.
 */
import type { Encoded } from '@unsaid/codec';
import type { CannotRunCode, Outcome } from '@unsaid/core';
import { OUTCOME_CHARS, OVERSIZE } from '../../sandbox/env.ts';

/** Every code, so a forged one is refused. A `Record` makes the compiler check the list is complete. */
const CODES: Record<CannotRunCode, true> = {
  added: true,
  removed: true,
  'unsupported-param': true,
  'node-builtin': true,
  'import-unresolved': true,
  network: true,
  dom: true,
  'file-system': true,
  database: true,
  'hidden-state': true,
  eval: true,
  'build-failed': true,
  'too-large': true,
  limit: true,
};

/** Deeper than the codec ever writes (it stops at 100), shallow enough for the recursive readers of the core. */
const MAX_DEPTH = 128;

/** True when a parsed JSON value nests no deeper than `MAX_DEPTH`. Iterative, so a deep value cannot overflow the stack here. */
function shallow(value: unknown): boolean {
  const stack: [unknown, number][] = [[value, 0]];
  while (stack.length > 0) {
    const [item, depth] = stack.pop() as [unknown, number];
    if (typeof item !== 'object' || item === null) continue;
    if (depth >= MAX_DEPTH) return false;
    for (const child of Object.values(item)) stack.push([child, depth + 1]);
  }
  return true;
}

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** A fresh, well-formed outcome built from parsed JSON, or `null`. Extra keys are dropped. */
function wellFormed(value: unknown): Outcome | null {
  const o = record(value);
  if (o === null) return null;
  if (o['kind'] === 'timeout') return { kind: 'timeout' };
  if (o['kind'] === 'return') return 'value' in o && shallow(o['value']) ? { kind: 'return', value: o['value'] as Encoded } : null;
  if (o['kind'] === 'throw') {
    const [name, message] = [o['name'], o['message']];
    return typeof name === 'string' && typeof message === 'string' ? { kind: 'throw', name, message } : null;
  }
  const reason = record(o['reason']);
  if (o['kind'] !== 'blocked' || reason === null) return null;
  const [code, detail] = [reason['code'], reason['detail']];
  return typeof code === 'string' && Object.hasOwn(CODES, code) && typeof detail === 'string'
    ? { kind: 'blocked', reason: { code: code as CannotRunCode, detail } }
    : null;
}

/** One outcome from the sandbox's text, or `OVERSIZE` when the text is not a well-formed outcome within the limits. */
export function parseOutcome(text: unknown): Outcome {
  if (typeof text !== 'string' || text.length > OUTCOME_CHARS) return OVERSIZE;
  try {
    return wellFormed(JSON.parse(text)) ?? OVERSIZE;
  } catch {
    return OVERSIZE;
  }
}
