// The verdict line (the largest thing on the page) and, until it exists, the stage progress with live counters.
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { RunTracks } from "../styles/tracks.tsx";
import { formatCount } from "../views/index.ts";
import type { AnalysisState, Stage } from "../pipeline/index.ts";

const STAGES: [Stage, string][] = [
  ["fetch", "Reading the pull request"],
  ["discover", "Finding changed functions"],
  ["build", "Building both versions"],
  ["plan", "Choosing inputs"],
  ["run", "Running both versions side by side"],
  ["label", "Checking the pull request text"],
  ["screen", "Writing each screen"],
];

/** Totals over every function, from reports when they exist and from progress while runs go. */
export function totals(state: AnalysisState) {
  let inputs = 0;
  let planned = 0;
  let changes = 0;
  for (const f of state.functions) {
    inputs += f.report?.inputsRun ?? f.progress?.inputsRun ?? 0;
    planned += f.report?.inputsRun ?? f.progress?.inputsPlanned ?? 0;
    changes += f.report?.groups.length ?? f.progress?.groups ?? 0;
  }
  return { inputs, planned, changes, functions: state.functions.length };
}

const n = (value: number, one: string, many: string) => `${value === 1 ? one : many}`;

export function Progress({ state }: { state: AnalysisState }) {
  const at = STAGES.findIndex(([stage]) => stage === state.stage);
  const t = totals(state);
  return (
    <section className="progress" aria-labelledby="progress-title">
      <h2 id="progress-title" className="sr-only">
        Progress
      </h2>
      <ol className="stages">
        {STAGES.map(([stage, text], i) => (
          <li key={stage} className={i < at ? "stage stage-done" : i === at ? "stage stage-now" : "stage"} aria-current={i === at ? "step" : undefined}>
            <span className="stage-mark" aria-hidden="true">
              {i < at && <Check size={12} />}
            </span>
            {text}
          </li>
        ))}
      </ol>
      <div className="counters" role="status">
        {state.stage === "discover" && state.files ? (
          <p>
            <span className="num">{formatCount(state.files.done)}</span> of <span className="num">{formatCount(state.files.total)}</span>{" "}
            changed {n(state.files.total, "file", "files")} read
          </p>
        ) : (
          <p>
            <span className="num">{formatCount(t.functions)}</span> {n(t.functions, "function", "functions")} found
          </p>
        )}
        <p>
          <span className="num">{formatCount(t.inputs)}</span> {n(t.inputs, "input", "inputs")} checked
        </p>
        <p>
          <span className={t.changes > 0 ? "num accent" : "num"}>{formatCount(t.changes)}</span>{" "}
          {n(t.changes, "behaviour change", "behaviour changes")} so far
        </p>
      </div>
      <RunTracks fraction={t.planned ? t.inputs / t.planned : 0} forks={t.changes} />
    </section>
  );
}

/** `children`: a notice about the run (a model step that did not answer), shown beside the line. */
export function VerdictLine({ verdict: v, children }: { verdict: NonNullable<AnalysisState["verdict"]>; children?: ReactNode }) {
  const extra: [number, string][] = [
    [v.intended, "intended"],
    [v.notChecked, "not checked"],
    [v.cannotRun, v.cannotRun === 1 ? "function cannot run" : "functions cannot run"],
    [v.notAnalysed, v.notAnalysed === 1 ? "function not analysed" : "functions not analysed"],
  ];
  return (
    <section className="verdict" aria-labelledby="verdict-line">
      {v.changes === 0 ? (
        <h2 id="verdict-line" className="verdict-line">
          {v.ran > 0 ? (
            <>
              No behaviour change found on <span className="num">{formatCount(v.inputs)}</span> inputs
            </>
          ) : (
            "Nothing here could run"
          )}
        </h2>
      ) : (
        <h2 id="verdict-line" className="verdict-line">
          <span className="num">{formatCount(v.changes)}</span>{" "}
          {n(v.changes, "behaviour change", "behaviour changes")}:{" "}
          <span className="verdict-part">
            <span className="num">{formatCount(v.described)}</span> described,
          </span>{" "}
          <span className="verdict-part">
            <span className={v.unsaid > 0 ? "num accent" : "num"}>{formatCount(v.unsaid)}</span>{" "}
            <span className={v.unsaid > 0 ? "accent" : undefined}>unsaid</span>
          </span>
        </h2>
      )}
      <ul className="verdict-more">
        {extra
          .filter(([count]) => count > 0)
          .map(([count, text]) => (
            <li key={text} className="chip">
              <span className="num">{formatCount(count)}</span> {text}
            </li>
          ))}
        <li className="chip">
          <span className="num">{formatCount(v.inputs)}</span> inputs checked
        </li>
      </ul>
      {children}
    </section>
  );
}
