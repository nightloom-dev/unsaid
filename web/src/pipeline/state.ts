// The state of one analysis and the only function that changes it. Screens read it; nothing else writes it.
import type { ErrorCode, Label } from '@unsaid/api';
import type { FunctionPair, FunctionReport, Progress, PrSnapshot } from '@unsaid/core';
import type { Skipped } from './order.ts';

export type Stage = 'fetch' | 'discover' | 'build' | 'plan' | 'run' | 'label' | 'screen' | 'done' | 'failed';

export interface Screen {
  /** OpenUI Lang. While streaming, only lines that passed the streaming lint; at the end, a program that passed lint. */
  text: string;
  streaming: boolean;
  source: 'model' | 'default';
}

export interface FunctionState {
  pair: FunctionPair;
  /** The last batch of the run, until the report arrives. */
  progress?: Progress;
  report?: FunctionReport;
  /** Labels of this function's groups. A group without one is "not checked". */
  labels: Label[];
  /** Null until the screen step starts; stays null for a function that did not run. */
  screen: Screen | null;
  /** Group ids the user marked "This is intended". */
  intended: string[];
  /** npm packages the bundle of either side pulled in, with exact versions. */
  resolved: { pkg: string; version: string }[];
}

/** The verdict line, counted over behaviour groups, and the INV-10 count over functions. */
export interface Verdict {
  changes: number;
  described: number;
  unsaid: number;
  intended: number;
  notChecked: number;
  /** Inputs run over all functions: "No behaviour change found on N inputs" when `changes` is 0. */
  inputs: number;
  /** Functions found = ran + cannotRun + notAnalysed (INV-10). */
  found: number;
  ran: number;
  cannotRun: number;
  notAnalysed: number;
}

export interface AnalysisState {
  stage: Stage;
  snapshot?: PrSnapshot;
  functions: FunctionState[];
  /** Present once the stage is `done`, and kept up to date when the user marks groups. */
  verdict?: Verdict;
  /** Why the analysis stopped (`stage` is `failed`). */
  error?: { message: string };
  /** A model step was not available (for example `allowance-spent`); the analysis went on without it. */
  notice?: { code: ErrorCode; message: string };
  /** The group whose flag sheet is open. */
  flagged: string | null;
  /** While discovery runs: changed source files done of those it reads. */
  files?: { done: number; total: number };
  /** Changed files discovery did not read (test files, over the file limit), with the reason. */
  skipped?: Skipped[];
}

export type Action =
  | { type: 'stage'; stage: Stage }
  | { type: 'snapshot'; snapshot: PrSnapshot }
  | { type: 'files'; done: number; total: number }
  | { type: 'skipped'; skipped: Skipped[] }
  | { type: 'functions'; pairs: FunctionPair[] }
  | { type: 'resolved'; functionIds: string[]; resolved: FunctionState['resolved'] }
  | { type: 'progress'; progress: Progress }
  | { type: 'report'; report: FunctionReport }
  | { type: 'labels'; labels: Label[] }
  | { type: 'screen'; functionId: string; screen: Screen }
  | { type: 'intended'; groupId: string }
  | { type: 'flag'; groupId: string | null }
  | { type: 'notice'; code: ErrorCode; message: string }
  | { type: 'failed'; message: string };

export const initialState: AnalysisState = { stage: 'fetch', functions: [], flagged: null };

/** The verdict of these functions. Every function counts in exactly one of ran, cannot run, not analysed. */
export function verdictOf(functions: FunctionState[]): Verdict {
  const v: Verdict = { changes: 0, described: 0, unsaid: 0, intended: 0, notChecked: 0, inputs: 0, found: functions.length, ran: 0, cannotRun: 0, notAnalysed: 0 };
  for (const f of functions) {
    const status = f.report?.status ?? 'not-analysed';
    if (status === 'ran') v.ran += 1;
    else if (status === 'cannot-run') v.cannotRun += 1;
    else v.notAnalysed += 1;
    v.inputs += f.report?.inputsRun ?? 0;
    for (const group of f.report?.groups ?? []) {
      v.changes += 1;
      const label = f.labels.find((l) => l.groupId === group.id)?.label;
      if (f.intended.includes(group.id)) v.intended += 1;
      else if (label === 'described') v.described += 1;
      else if (label === 'unsaid') v.unsaid += 1;
      else v.notChecked += 1;
    }
  }
  return v;
}

function update(state: AnalysisState, functionId: string, change: (f: FunctionState) => FunctionState): AnalysisState {
  return { ...state, functions: state.functions.map((f) => (f.pair.id === functionId ? change(f) : f)) };
}

const ownerOf = (state: AnalysisState, groupId: string) =>
  state.functions.find((f) => f.report?.groups.some((g) => g.id === groupId))?.pair.id;

function apply(state: AnalysisState, action: Action): AnalysisState {
  switch (action.type) {
    case 'stage':
      return { ...state, stage: action.stage };
    case 'snapshot':
      return { ...state, snapshot: action.snapshot };
    case 'files':
      return { ...state, files: { done: action.done, total: action.total } };
    case 'skipped':
      return { ...state, skipped: action.skipped };
    case 'functions':
      return { ...state, functions: action.pairs.map((pair) => ({ pair, labels: [], screen: null, intended: [], resolved: [] })) };
    case 'resolved':
      return {
        ...state,
        functions: state.functions.map((f) => (action.functionIds.includes(f.pair.id) ? { ...f, resolved: action.resolved } : f)),
      };
    case 'progress':
      return update(state, action.progress.functionId, (f) => ({ ...f, progress: action.progress }));
    case 'report':
      return update(state, action.report.functionId, (f) => ({ ...f, report: action.report }));
    case 'labels':
      return {
        ...state,
        functions: state.functions.map((f) => {
          const ids = new Set(f.report?.groups.map((g) => g.id));
          return { ...f, labels: [...f.labels, ...action.labels.filter((l) => ids.has(l.groupId))] };
        }),
      };
    case 'screen':
      return update(state, action.functionId, (f) => ({ ...f, screen: action.screen }));
    case 'intended': {
      const owner = ownerOf(state, action.groupId);
      if (owner === undefined) return state;
      return update(state, owner, (f) => ({
        ...f,
        intended: f.intended.includes(action.groupId) ? f.intended.filter((id) => id !== action.groupId) : [...f.intended, action.groupId],
      }));
    }
    case 'flag':
      return { ...state, flagged: action.groupId };
    case 'notice':
      return { ...state, notice: { code: action.code, message: action.message } };
    case 'failed':
      return { ...state, stage: 'failed', error: { message: action.message } };
  }
}

/** The next state. Once the analysis is done, the verdict follows every change. */
export function reduce(state: AnalysisState, action: Action): AnalysisState {
  const next = apply(state, action);
  return next.stage === 'done' ? { ...next, verdict: verdictOf(next.functions) } : next;
}
