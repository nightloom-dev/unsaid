import type { Encoded } from '../../../codec/src/index.ts';
import type { CannotRun, FunctionPair } from '../functions.ts';
import type { Side } from '../pr.ts';
import { DEFAULT_BUDGET, sameOutcome } from '../run.ts';
import type { Budget, Executor, Outcome, ProbeResult, RunEnv } from '../run.ts';

/** One input on which the two sides did not give the same outcome. */
export interface Divergence {
  /** Position of the input in the list given to `diffRun`. */
  index: number;
  args: Encoded[];
  old: Outcome;
  new: Outcome;
}

/** What the caller gives a differential run besides the inputs and the executor. */
export interface DiffRunOptions {
  /** The clock: milliseconds, only differences are used. */
  now: () => number;
  /** Overrides of `DEFAULT_BUDGET`. */
  budget?: Partial<Budget>;
  /** Called after every batch with the count of inputs run and every divergence found so far. */
  onBatch?: (inputsRun: number, divergences: readonly Divergence[]) => void;
}

/** The raw result of a differential run, before shrinking and grouping. */
export interface DiffRunResult {
  env: RunEnv;
  /** Inputs that were sent to both sides. */
  inputsRun: number;
  /** Inputs on which both sides gave the same outcome. `inputsRun - agreed` is `divergences.length` unless `cannotRun` is set. */
  agreed: number;
  /** In input order. Empty when `cannotRun` is set. */
  divergences: Divergence[];
  /** Why the run ended: every input was run, a budget ended it, or the function turned out not to be runnable. */
  stopped: 'done' | 'max-inputs' | 'max-ms' | 'cannot-run';
  /** Set when a call was blocked (its reason is passed on) or a side answered differently to the same input twice (`hidden-state`). */
  cannotRun?: CannotRun;
  /** Wall time in milliseconds, by the injected clock. */
  ms: number;
}

/** One input with the outcome of each side. */
export interface Answer {
  args: Encoded[];
  old: Outcome;
  new: Outcome;
}

/** Sends one batch to both sides at once and pairs the outcomes with their inputs. */
export async function callBoth(functionId: string, batch: Encoded[][], exec: Executor): Promise<Answer[]> {
  const [old, next] = await Promise.all([exec.call('old', functionId, batch), exec.call('new', functionId, batch)]);
  if (old.length !== batch.length || next.length !== batch.length) {
    throw new Error(`executor returned ${old.length} and ${next.length} outcomes for ${batch.length} inputs`);
  }
  return batch.flatMap((args, i) => {
    const [a, b] = [old[i], next[i]];
    return a === undefined || b === undefined ? [] : [{ args, old: a, new: b }];
  });
}

/** The side whose second answer to the same input differs from its first, if any. A timeout on either try is not compared: it is about time, not state. */
function unstableSide(first: Answer[], second: Answer[]): Side | null {
  const changed = (a: Outcome, b: Outcome | undefined): boolean =>
    b !== undefined && a.kind !== 'timeout' && b.kind !== 'timeout' && !sameOutcome(a, b);
  const differs = (side: Side): boolean => first.some((answer, i) => changed(answer[side], second[i]?.[side]));
  return differs('old') ? 'old' : differs('new') ? 'new' : null;
}

/**
 * Sends the inputs to both sides in batches, in order, and collects the inputs on which the outcomes differ.
 * The first batch is sent twice: a side that answers differently the second time has hidden state.
 * A throw and a timeout are outcomes to compare. A blocked call ends the run as "cannot run".
 * Rejects only when the executor rejects or breaks its promise of one outcome per input.
 */
export async function diffRun(
  functionId: string,
  inputs: Encoded[][],
  exec: Executor,
  options: DiffRunOptions,
): Promise<DiffRunResult> {
  const budget: Budget = { ...DEFAULT_BUDGET, ...options.budget };
  const start = options.now();
  const planned = inputs.slice(0, Math.max(0, budget.maxInputs));
  const step = Math.max(1, budget.batchSize);
  const result: DiffRunResult = {
    env: await exec.env(),
    inputsRun: 0,
    agreed: 0,
    divergences: [],
    stopped: planned.length < inputs.length ? 'max-inputs' : 'done',
    ms: 0,
  };

  for (let at = 0; at < planned.length && result.cannotRun === undefined; at += step) {
    if (options.now() - start >= budget.maxMs) {
      result.stopped = 'max-ms';
      break;
    }
    const batch = planned.slice(at, at + step);
    const answers = await callBoth(functionId, batch, exec);
    result.inputsRun += batch.length;

    const blocked = answers.flatMap((answer) => [answer.old, answer.new]).find((outcome) => outcome.kind === 'blocked');
    if (blocked?.kind === 'blocked') {
      result.cannotRun = blocked.reason;
    } else if (at === 0) {
      const side = unstableSide(answers, await callBoth(functionId, batch, exec));
      if (side !== null) {
        result.cannotRun = {
          code: 'hidden-state',
          detail: `the ${side} version answered differently to the same input twice`,
        };
      }
    }

    answers.forEach((answer, i) => {
      if (sameOutcome(answer.old, answer.new)) result.agreed += 1;
      else result.divergences.push({ index: at + i, ...answer });
    });
    options.onBatch?.(result.inputsRun, result.divergences);
  }

  if (result.cannotRun !== undefined) {
    result.stopped = 'cannot-run';
    result.divergences = [];
  }
  result.ms = options.now() - start;
  return result;
}

/** Runs one input on both sides, for the live console. */
export async function probe(pair: FunctionPair, args: Encoded[], exec: Executor): Promise<ProbeResult> {
  const [answer] = await callBoth(pair.id, [args], exec);
  if (answer === undefined) throw new Error('executor returned no outcome');
  return { old: answer.old, new: answer.new, same: sameOutcome(answer.old, answer.new) };
}
