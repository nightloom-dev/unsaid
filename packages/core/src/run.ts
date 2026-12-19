import { same } from '../../codec/src/index.ts';
import type { Encoded } from '../../codec/src/index.ts';
import type { CannotRun, FunctionPair } from './functions.ts';
import type { InputPlan } from './inputs.ts';
import type { Side } from './pr.ts';

/** How one call of one side ended. */
export type Outcome =
  /** The function returned (or its promise resolved with) this value. */
  | { kind: 'return'; value: Encoded }
  /** The function threw (or its promise rejected). For a thrown `Error`: its name and message. For any other thrown value: name `Thrown`, message `show(encode(value))`. */
  | { kind: 'throw'; name: string; message: string }
  /** The call did not finish inside the executor's time limit for one call. */
  | { kind: 'timeout' }
  /** The call reached for something the sandbox cuts off: the network, the DOM, a Node built-in, the file system, a database, `eval`. `reason.detail` names the API. */
  | { kind: 'blocked'; reason: CannotRun };

/** True when two outcomes are the same behaviour: same kind, and the same value (codec `same`) or the same error name and message. */
export function sameOutcome(a: Outcome, b: Outcome): boolean {
  if (a.kind === 'return' && b.kind === 'return') return same(a.value, b.value);
  if (a.kind === 'throw' && b.kind === 'throw') return a.name === b.name && a.message === b.message;
  if (a.kind === 'blocked' && b.kind === 'blocked') return a.reason.code === b.reason.code;
  return a.kind === b.kind;
}

/** The surroundings of a run that the engine cannot fix but prints with every result. */
export interface RunEnv {
  /** IANA time zone of the visitor's browser, for example `Europe/Kyiv`. */
  timeZone: string;
  /** BCP 47 locale of the visitor's browser, for example `en-US`. */
  locale: string;
  /** What `Date.now()` returns inside the sandbox for the whole run: milliseconds since the epoch. */
  frozenNow: number;
}

/**
 * Port: runs calls of one side of one function. The core defines it; `web/src/sandbox` implements it.
 *
 * The implementer promises:
 * - `call` resolves with exactly one outcome per input, in input order: `outcomes[i]` belongs to `batch[i]`. An empty batch resolves with `[]`.
 * - Nothing the function under test does makes `call` reject. A throw, a rejected promise, a call over the time limit and a reach
 *   for something cut off are outcomes (`throw`, `timeout`, `blocked`). After a `timeout` the rest of the batch still runs.
 * - A returned promise is awaited before the result is encoded.
 * - Every call gets freshly decoded arguments, so a function that changes its arguments cannot affect another call or the other side.
 * - One side keeps one module instance for the whole life of the executor (replaced only after a `timeout`), so state kept
 *   between calls stays visible to the same-input-twice probe.
 * - Calls of one side run one at a time, in the order they were sent. `old` and `new` are independent and may run at the same time.
 * - `env` gives the same answer for the whole life of the executor.
 * - `call` rejects only when the executor itself cannot work: unknown `functionId`, sandbox lost, or called after `dispose`.
 * - `dispose` stops everything and may be called more than once.
 *
 * The core promises: it awaits one `call` per side before sending the next one for that side, sends at most
 * `Budget.batchSize` inputs per call, and lets a rejection of `call` reject the whole run.
 * The time limit for one call belongs to the implementer; the time limit for a whole function belongs to the core (`Budget.maxMs`).
 */
export interface Executor {
  env(): Promise<RunEnv>;
  call(side: Side, functionId: string, batch: Encoded[][]): Promise<Outcome[]>;
  dispose(): void;
}

/** What kind of difference a behaviour group is about. */
export type ChangeKind =
  | 'now-throws'
  | 'no-longer-throws'
  | 'error-changed'
  | 'type-changed'
  | 'length-changed'
  | 'order-changed'
  | 'number-changed'
  | 'text-changed'
  | 'value-changed'
  | 'timeout-changed';

/** FNV-1a hash of a text as an unsigned 32-bit number: the source of plan seeds and group ids. */
export function hash32(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

/** One input and what each side did with it. */
export interface Example {
  /** The arguments, one per parameter, in order. */
  args: Encoded[];
  old: Outcome;
  new: Outcome;
  /** `specIds[i]` is the id of the generator spec that produced `args[i]`; empty for an input typed into the console. */
  specIds: string[];
}

/** One behaviour change: all the inputs whose outputs differ in the same way at the same place. */
export interface Group {
  /** `hash32` of the signature (`functionId`, `kind`, `path`) as 8 hex digits. The same change has the same id on every run. */
  id: string;
  functionId: string;
  kind: ChangeKind;
  /** Where in the result the two sides first differ: `$` is the whole result, `[]` is some item of a list (the index is left out, so one change is one group), `.key` or `["key"]` is a key, for example `$[].total`. */
  path: string;
  /** How many of the inputs run fall into this group. */
  count: number;
  /** The smallest input found that keeps this signature. */
  minimal: Example;
  /** At most 20 examples, in the order they were found; `minimal` is not repeated here unless it was found as is. */
  examples: Example[];
  /** Properties of the input that hold for every example of the group, as short English phrases such as `odd count of "`. */
  holds: string[];
}

/** The result of the analysis of one function. Each function ends in exactly one `status`. */
export interface FunctionReport {
  functionId: string;
  status: 'ran' | 'cannot-run' | 'not-analysed';
  /** Present exactly when `status` is not `ran`; the code is `limit` for `not-analysed`. */
  cannotRun?: CannotRun;
  /** Inputs that were sent to both sides. */
  inputsRun: number;
  /** Inputs on which both sides gave the same outcome. When `status` is `ran`, `inputsRun - agreed` is the sum of `groups[i].count`. */
  agreed: number;
  /** Behaviour groups, largest first; empty unless `status` is `ran`. */
  groups: Group[];
  /** `null` when nothing was executed (a static "cannot run", a failed build, `not-analysed`). */
  env: RunEnv | null;
  /** The seed of the input plan. */
  seed: number;
  /** Wall time of the run in milliseconds, by the injected clock. */
  ms: number;
}

/** Limits of the run of one function. */
export interface Budget {
  /** Inputs beyond this number are not run. */
  maxInputs: number;
  /** No new batch starts after this many milliseconds. */
  maxMs: number;
  /** Inputs per `Executor.call`; progress and the clock are checked between batches. */
  batchSize: number;
}

/** The defaults of the spec: 2,000 inputs and 8 seconds per function. */
export const DEFAULT_BUDGET: Budget = { maxInputs: 2000, maxMs: 8000, batchSize: 50 };

/** Sent after every batch of a run. */
export interface Progress {
  functionId: string;
  inputsRun: number;
  /** How many inputs the run will send if no budget stops it. */
  inputsPlanned: number;
  /** Inputs so far on which the two sides differ. */
  diverged: number;
  /** Behaviour groups found so far. */
  groups: number;
}

/** What the caller gives a run besides the plan and the executor. */
export interface RunOptions {
  /** The clock: milliseconds, only differences are used (`performance.now` fits). The core has no clock of its own. */
  now: () => number;
  /** Overrides of `DEFAULT_BUDGET`. */
  budget?: Partial<Budget>;
  onProgress?: (progress: Progress) => void;
}

/**
 * Runs one function pair on the inputs of its plan and reports the behaviour groups.
 * A pair with `cannotRun` is not executed. A `blocked` outcome or an unstable side turns the report into `cannot-run`.
 */
export type Run = (pair: FunctionPair, plan: InputPlan, exec: Executor, options: RunOptions) => Promise<FunctionReport>;

/** The answer of the live console for one input. */
export interface ProbeResult {
  old: Outcome;
  new: Outcome;
  /** `sameOutcome(old, new)`. */
  same: boolean;
}

/** Runs one input on both sides, for the live console. No model, no plan, no budget. */
export type Probe = (pair: FunctionPair, args: Encoded[], exec: Executor) => Promise<ProbeResult>;
