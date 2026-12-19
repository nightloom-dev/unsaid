// The analysis page: the PR, the verdict (or the progress until it exists), the function list, one function screen.
import type { PrRef, PrSnapshot } from "@unsaid/core";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import type { Analysis, AnalysisState, FunctionState } from "../pipeline/index.ts";
import { cannotRunText, formatCount, pathOf } from "../views/index.ts";
import type { Start } from "./app.tsx";
import { FunctionView } from "./function-view.tsx";
import { RouteLink } from "./route.tsx";
import { Notice, NothingToRun, SkippedFiles, Stopped } from "./states.tsx";
import { Progress, VerdictLine } from "./verdict.tsx";

function PrHeader({ pr, snapshot, stopped }: { pr: PrRef; snapshot?: PrSnapshot; stopped: boolean }) {
  const short = (sha: string) => sha.slice(0, 7);
  const commit = (sha: string) => `https://github.com/${pr.owner}/${pr.repo}/commit/${sha}`;
  return (
    <header className="pr-head">
      <p className="pr-repo mono">
        {pr.owner}/{pr.repo} <span className="faint">#{pr.number}</span>
      </p>
      <h1 className="pr-title">{snapshot?.title ?? (stopped ? `Pull request #${pr.number}` : "Reading the pull request…")}</h1>
      {snapshot && (
        <p className="pr-meta faint">
          <span>by {snapshot.author}</span>
          <span>
            main{" "}
            <a className="mono" href={commit(snapshot.oldSha)} target="_blank" rel="noreferrer">
              {short(snapshot.oldSha)}
            </a>{" "}
            → PR{" "}
            <a className="mono" href={commit(snapshot.newSha)} target="_blank" rel="noreferrer">
              {short(snapshot.newSha)}
            </a>
          </span>
          <a href={snapshot.url} target="_blank" rel="noreferrer">
            Open on GitHub <ExternalLink size={13} aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      )}
    </header>
  );
}

/** The short state of one function for the list. */
function brief(f: FunctionState): { text: string; accent: boolean } {
  const cannot = f.report?.cannotRun ?? f.pair.cannotRun;
  if (cannot) return { text: cannot.code === "limit" ? "not analysed" : `cannot run: ${cannotRunText(cannot.code).toLowerCase()}`, accent: false };
  if (!f.report) return { text: f.progress ? `running, ${formatCount(f.progress.inputsRun)} inputs` : "waiting", accent: false };
  const groups = f.report.groups;
  if (groups.length === 0) return { text: "no change", accent: false };
  const unsaid = groups.filter((g) => !f.intended.includes(g.id) && f.labels.find((l) => l.groupId === g.id)?.label === "unsaid").length;
  return {
    text: `${formatCount(groups.length)} ${groups.length === 1 ? "change" : "changes"}${unsaid ? `, ${formatCount(unsaid)} unsaid` : ""}`,
    accent: unsaid > 0,
  };
}

function FunctionList({ pr, functions, selected }: { pr: PrRef; functions: FunctionState[]; selected: FunctionState }) {
  return (
    <nav className="fn-list" aria-label="Changed functions">
      <h2 className="eyebrow">
        {formatCount(functions.length)} changed {functions.length === 1 ? "function" : "functions"}
      </h2>
      <ol>
        {functions.map((f) => {
          const state = brief(f);
          return (
            <li key={f.pair.id}>
              <RouteLink route={{ pr, fn: f.pair.name }} className="fn-item" current={f === selected}>
                <code className="fn-item-name">{f.pair.name}</code>
                <span className="fn-item-path faint">{pathOf(f.pair)}</span>
                <span className={state.accent ? "fn-item-state accent" : "fn-item-state dim"}>{state.text}</span>
              </RouteLink>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The function the route names, or the first with a change, or the first. */
const pick = (functions: FunctionState[], fn: string | null) =>
  functions.find((f) => f.pair.name === fn) ??
  functions.find((f) => (f.report?.groups.length ?? 0) > 0) ??
  functions[0];

/** "Download recording" for a gallery recorder: loaded only when the address has `?record`. */
const Recorder = lazy(() => import("./record.tsx"));

const FRESH: AnalysisState = { stage: "fetch", functions: [], flagged: null };

export function AnalysisPage({ pr, fn, start }: { pr: PrRef; fn: string | null; start: Start }) {
  const [attempt, setAttempt] = useState(0);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [state, setState] = useState<AnalysisState>(FRESH);

  // The page is keyed by the PR, so `pr` never changes here; a retry bumps `attempt`. Starting may wait for a gallery file.
  useEffect(() => {
    let gone = false;
    let run: Analysis | null = null;
    let stop = () => {};
    start(pr).then(
      (started) => {
        if (gone) return started.cancel();
        run = started;
        setAnalysis(started);
        stop = started.subscribe(setState);
      },
      (error: unknown) =>
        !gone && setState({ ...FRESH, stage: "failed", error: { message: error instanceof Error ? error.message : String(error) } }),
    );
    return () => {
      gone = true;
      stop();
      run?.cancel();
    };
  }, [start, attempt]);

  const selected = pick(state.functions, fn);
  const done = state.stage === "done";
  const notice = state.notice && <Notice notice={state.notice} />;
  const verdict = !state.error && state.verdict && state.functions.length > 0 ? state.verdict : null;
  return (
    <div className="analysis page">
      <RouteLink route={{ pr: null, fn: null }} className="back faint">
        <ArrowLeft size={15} aria-hidden="true" /> All examples
      </RouteLink>
      <PrHeader pr={pr} snapshot={state.snapshot} stopped={state.error !== undefined} />
      {state.error ? (
        <Stopped
          error={state.error}
          retry={() => {
            setState(FRESH);
            setAttempt((a) => a + 1);
          }}
        />
      ) : verdict ? (
        <VerdictLine verdict={verdict}>{notice}</VerdictLine>
      ) : (
        !state.verdict && !done && <Progress state={state} />
      )}
      {!verdict && notice}
      {state.skipped && state.skipped.length > 0 && <SkippedFiles skipped={state.skipped} />}
      {done && state.functions.length === 0 && <NothingToRun />}
      {done && analysis && new URLSearchParams(location.search).has("record") && (
        <Suspense fallback={null}>
          <Recorder state={state} analysis={analysis} />
        </Suspense>
      )}
      {selected && analysis && (
        <div className="analysis-body">
          <FunctionList pr={pr} functions={state.functions} selected={selected} />
          <FunctionView
            key={selected.pair.id}
            fn={selected}
            snapshot={state.snapshot}
            tools={analysis.tools}
            flagged={state.flagged}
            dismissFlag={analysis.dismissFlag}
          />
        </div>
      )}
    </div>
  );
}
