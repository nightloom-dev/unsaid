// One analysis from a pull request to its verdict: fetch → discover → build → plan → run → label → screen → done.
// The adapters (GitHub, bundler, sandbox) come in as arguments, so tests run the whole path on the core's fixtures.
import { LIMITS } from '@unsaid/api';
import type { GalleryFile, ParamPlan, ScreenEvent } from '@unsaid/api';
import { discover, planInputs, run } from '@unsaid/core';
import type { CannotRun, Executor, FileReader, FunctionPair, FunctionReport, PrRef, PrSnapshot, Side } from '@unsaid/core';
import { defaultScreen, lint } from '@unsaid/screen';
import { chunks, functionBrief, groupBriefs, prText } from './briefs.ts';
import { filesToRead, runOrder } from './order.ts';
import { initialState, reduce } from './state.ts';
import type { Action, AnalysisState, Screen } from './state.ts';
import { gallerySteps, liveSteps, StepError } from './steps.ts';
import type { Steps } from './steps.ts';
import { toolsFor } from './tools.ts';
import type { Tools } from './tools.ts';

/** What the pipeline needs of a bundle: its npm packages. The rest goes to the sandbox as is. */
export interface Built {
  resolved: { pkg: string; version: string }[];
}

/** The adapters of the architecture map (web/src/github, bundle, sandbox), the network and the clock. */
export interface Adapters<B extends Built> {
  loadSnapshot(ref: PrRef): Promise<PrSnapshot>;
  reader(snapshot: PrSnapshot): FileReader;
  build(side: Side, snapshot: PrSnapshot, path: string, exportNames: string[], read: FileReader): Promise<B | { cannotRun: CannotRun }>;
  createExecutor(old: B, next: B, pairs: FunctionPair[], opts: { callTimeoutMs: number }): Promise<Executor>;
  fetch: typeof fetch;
  /** Milliseconds; only differences are used. */
  now(): number;
}

export type Mode = 'live' | { gallery: GalleryFile };

export interface Analysis {
  /** Called at once with the current state, then on every change. Returns the unsubscribe function. */
  subscribe(listener: (state: AnalysisState) => void): () => void;
  /** The Renderer's toolProvider. */
  tools: Tools;
  /** Closes the flag sheet the `flag` tool opened (`flagged` back to null). */
  dismissFlag(): void;
  /** The step answers this analysis used, by step key: the `steps` of a gallery file. */
  recording(): Record<string, unknown>;
  /** Stops the analysis and releases the sandbox. */
  cancel(): void;
}

/**
 * The spec's limits per pull request: at most 12 functions run, 60 s of runs from the start of the run stage, 200 ms per
 * call; and discovery (the compiler, then the changed files) stops the analysis with a reason after 15 s.
 */
export const PR_LIMITS = { functions: 12, ms: 60_000, callTimeoutMs: 200, discoverMs: 15_000 } as const;

const stopped = (pair: FunctionPair, status: 'cannot-run' | 'not-analysed', reason: CannotRun): FunctionReport => ({
  functionId: pair.id,
  status,
  cannotRun: reason,
  inputsRun: 0,
  agreed: 0,
  groups: [],
  env: null,
  seed: 0,
  ms: 0,
});

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function createPipeline<B extends Built>(adapters: Adapters<B>): (ref: PrRef, mode: Mode) => Analysis {
  return (ref, mode) => {
    let state = initialState;
    const listeners = new Set<(state: AnalysisState) => void>();
    const dispatch = (action: Action) => {
      state = reduce(state, action);
      for (const listener of listeners) listener(state);
    };
    const abort = new AbortController();
    const executors = new Map<string, Executor>();
    const steps = mode === 'live' ? liveSteps(adapters.fetch, abort.signal) : gallerySteps(mode.gallery);
    const cancelled = () => abort.signal.aborted;

    void analyse(ref, mode, adapters, steps, dispatch, executors, cancelled).catch((error: unknown) => {
      if (!cancelled()) dispatch({ type: 'failed', message: message(error) });
    });

    return {
      subscribe(listener) {
        listeners.add(listener);
        listener(state);
        return () => listeners.delete(listener);
      },
      tools: toolsFor(() => state, dispatch, executors),
      dismissFlag: () => dispatch({ type: 'flag', groupId: null }),
      recording: () => steps.kept(),
      cancel() {
        abort.abort();
        for (const exec of executors.values()) exec.dispose();
        executors.clear();
      },
    };
  };
}

/** A model step that fails is a notice, never the end of the analysis: it goes on without that step (SPEC §8). */
async function softly<T>(dispatch: (action: Action) => void, step: () => Promise<T>): Promise<T | null> {
  try {
    return await step();
  } catch (error) {
    const code = error instanceof StepError ? error.code : 'upstream';
    dispatch({ type: 'notice', code, message: message(error) });
    return null;
  }
}

const isStopped = <B,>(built: B | { cannotRun: CannotRun }): built is { cannotRun: CannotRun } =>
  typeof built === 'object' && built !== null && 'cannotRun' in built;

async function analyse<B extends Built>(
  ref: PrRef,
  mode: Mode,
  adapters: Adapters<B>,
  steps: Steps,
  dispatch: (action: Action) => void,
  executors: Map<string, Executor>,
  cancelled: () => boolean,
): Promise<void> {
  const snapshot = mode === 'live' ? await adapters.loadSnapshot(ref) : mode.gallery.snapshot;
  dispatch({ type: 'snapshot', snapshot });
  dispatch({ type: 'stage', stage: 'discover' });
  const read = adapters.reader(snapshot);
  const files = filesToRead(snapshot.files);
  if (files.skipped.length > 0) dispatch({ type: 'skipped', skipped: files.skipped });
  dispatch({ type: 'files', done: 0, total: files.read.length });
  const found = discover({ ...snapshot, files: files.read }, read, (done, total) => dispatch({ type: 'files', done, total }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, fail) => {
    const seconds = PR_LIMITS.discoverMs / 1000;
    timer = setTimeout(() => fail(new Error(`Reading the changed files took longer than ${seconds} seconds, so the analysis stopped. The file hosts may be slow right now; try again, or open an example.`)), PR_LIMITS.discoverMs);
  });
  // Run order, also the order on the page: plain utilities take the run slots before components and request handlers.
  const pairs = runOrder(await Promise.race([found, late]).finally(() => clearTimeout(timer)));
  dispatch({ type: 'functions', pairs });
  if (cancelled()) return;

  // Static "cannot run" first, then the limit of the spec, in run order; the rest is built and run.
  const runnable: FunctionPair[] = [];
  for (const pair of pairs) {
    if (pair.cannotRun || !pair.old || !pair.new) {
      const reason = pair.cannotRun ?? { code: pair.old ? 'removed' : 'added', detail: '' };
      dispatch({ type: 'report', report: stopped(pair, 'cannot-run', reason) });
    } else if (runnable.length >= PR_LIMITS.functions) {
      dispatch({ type: 'report', report: stopped(pair, 'not-analysed', { code: 'limit', detail: `only ${PR_LIMITS.functions} functions run per pull request` }) });
    } else runnable.push(pair);
  }
  const pr = snapshot.ref;
  const headSha = snapshot.newSha;
  const briefs = runnable.map(functionBrief);

  // The plan step runs while the bundles build.
  dispatch({ type: 'stage', stage: 'build' });
  const planned = Promise.all(
    chunks(briefs, LIMITS.functions).map(async (functions) => {
      const request = { pr, headSha, functions };
      const answer = await softly(dispatch, () => steps.plan(request));
      if (answer) await steps.keep('plan', request, answer);
      return answer?.plans ?? functions.map((): ParamPlan[] => []);
    }),
  ).then((lists) => lists.flat());

  // One build per side per changed file, one executor per file.
  const byFile = new Map<string, FunctionPair[]>();
  for (const pair of runnable) {
    const key = `${pair.old?.path}\n${pair.new?.path}`;
    byFile.set(key, [...(byFile.get(key) ?? []), pair]);
  }
  const ready: { pairs: FunctionPair[]; exec: Executor }[] = [];
  for (const group of byFile.values()) {
    const [first] = group;
    if (!first?.old || !first.new || cancelled()) return;
    const names = (side: Side) => group.flatMap((p) => p[side]?.exportName ?? []);
    // A bundler that throws is a failed build too: the functions still get their card (INV-10).
    const build = (side: Side, path: string) =>
      adapters.build(side, snapshot, path, names(side), read).catch((error: unknown) => ({ cannotRun: { code: 'build-failed' as const, detail: message(error) } }));
    const old = await build('old', first.old.path);
    const next = await build('new', first.new.path);
    if (isStopped(old) || isStopped(next)) {
      const reason = isStopped(old) ? old.cannotRun : isStopped(next) ? next.cannotRun : null;
      for (const pair of group) dispatch({ type: 'report', report: stopped(pair, 'cannot-run', reason ?? { code: 'build-failed', detail: '' }) });
      continue;
    }
    dispatch({ type: 'resolved', functionIds: group.map((p) => p.id), resolved: [...old.resolved, ...next.resolved] });
    try {
      const exec = await adapters.createExecutor(old, next, group, { callTimeoutMs: PR_LIMITS.callTimeoutMs });
      for (const pair of group) executors.set(pair.id, exec);
      ready.push({ pairs: group, exec });
    } catch (error) {
      for (const pair of group) dispatch({ type: 'report', report: stopped(pair, 'cannot-run', { code: 'build-failed', detail: message(error) }) });
    }
  }

  dispatch({ type: 'stage', stage: 'plan' });
  const plans = await planned;
  if (cancelled()) return;

  dispatch({ type: 'stage', stage: 'run' });
  // The 60 s are for running: fetching, the compiler, the builds and the model's plan (up to 2 × 45 s) do not count.
  const started = adapters.now();
  const reports: FunctionReport[] = [];
  for (const { pairs: group, exec } of ready) {
    for (const pair of group) {
      if (cancelled()) return;
      const left = PR_LIMITS.ms - (adapters.now() - started);
      if (left <= 0) {
        dispatch({ type: 'report', report: stopped(pair, 'not-analysed', { code: 'limit', detail: 'the time for this pull request ran out' }) });
        continue;
      }
      const plan = planInputs(pair, plans[runnable.indexOf(pair)] ?? []);
      const report = await run(pair, plan, exec, {
        now: adapters.now,
        budget: { maxMs: Math.min(left, 8000) },
        onProgress: (progress) => dispatch({ type: 'progress', progress }),
      });
      reports.push(report);
      dispatch({ type: 'report', report });
    }
  }

  dispatch({ type: 'stage', stage: 'label' });
  const groups = groupBriefs(reports.flatMap((r) => r.groups));
  for (const part of chunks(groups, LIMITS.labelGroups)) {
    const request = { pr, headSha, text: prText(snapshot), groups: part };
    const answer = await softly(dispatch, () => steps.labels(request));
    if (answer) {
      await steps.keep('labels', request, answer);
      dispatch({ type: 'labels', labels: answer.labels });
    }
  }
  if (cancelled()) return;

  dispatch({ type: 'stage', stage: 'screen' });
  await Promise.all(
    reports
      .filter((report) => report.status === 'ran')
      .map(async (report) => {
        const pair = runnable.find((p) => p.id === report.functionId);
        if (!pair) return;
        const fn = functionBrief(pair);
        const shown = groupBriefs(report.groups).slice(0, LIMITS.screenGroups);
        const show = (screen: Screen) => dispatch({ type: 'screen', functionId: pair.id, screen });
        const fallback = () => show({ text: defaultScreen(fn, shown), streaming: false, source: 'default' });
        if (shown.length === 0) return fallback();
        const request = { pr, headSha, fn, groups: shown };
        const text = await softly(dispatch, () => streamScreen(steps.screen(request), fn.id, shown, fn, show));
        if (text === null) return fallback();
        await steps.keep('screen', request, { text });
      }),
  );
  dispatch({ type: 'stage', stage: 'done' });
}

/**
 * Follows the screen events: `delta` appends, `reset` clears. The text is checked again here (INV-4): streamed lines
 * with the streaming lint, the end with the full lint. Answers the model's program, or null for the default screen.
 */
async function streamScreen(
  events: AsyncIterable<ScreenEvent>,
  functionId: string,
  groups: { id: string }[],
  fn: { params: { name: string }[] },
  show: (screen: Screen) => void,
): Promise<string | null> {
  const known = { functionId, groupIds: groups.map((g) => g.id), params: fn.params.map((p) => p.name) };
  let text = '';
  for await (const event of events) {
    if (event.type === 'reset') text = '';
    if (event.type === 'delta') {
      if (!lint(text + event.text, known, { partial: true }).ok) return null;
      text += event.text;
      show({ text, streaming: true, source: 'model' });
    }
    if (event.type === 'error') return null;
    if (event.type === 'done') {
      if (event.source !== 'model' || !lint(text, known).ok) return null;
      show({ text, streaming: false, source: 'model' });
      return text;
    }
  }
  return null;
}
