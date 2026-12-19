// FunctionScreen: one changed function — name, file, signature, state, its views, and the run footer.
import type { CannotRun, CannotRunCode, FunctionPair, FunctionReport, Progress } from "@unsaid/core";
import { Ban, CircleCheck, Hourglass } from "lucide-react";
import type { ReactNode } from "react";
import { RunTracks } from "../styles/tracks.tsx";
import { formatCount } from "./value.tsx";

const REASONS: Record<CannotRunCode, string> = {
  added: "Added by this pull request, so there is no old version to compare",
  removed: "Removed by this pull request, so there is no new version to compare",
  "unsupported-param": "Takes a parameter no generated value can stand for",
  "node-builtin": "Uses a Node built-in module",
  "import-unresolved": "An import could not be loaded",
  network: "Reaches for the network",
  dom: "Reads or changes the page",
  "file-system": "Reads the file system",
  database: "Talks to a database",
  "hidden-state": "Answers differently to the same input twice",
  eval: "Evaluates text as code",
  "build-failed": "Could not be built",
  "too-large": "Too large to build in the browser",
  limit: "Not analysed: the run budget was spent before this function",
};

/** One line for a "cannot run" reason; the detail (an API, an import, the first error line) goes next to it. */
export const cannotRunText = (code: CannotRunCode): string => REASONS[code];

export const signature = (pair: FunctionPair): string =>
  `${pair.name}(${pair.params.map((p) => `${p.name}${p.optional ? "?" : ""}${p.typeText ? `: ${p.typeText}` : ""}`).join(", ")})`;

export const pathOf = (pair: FunctionPair): string => pair.new?.path ?? pair.old?.path ?? "";

function CannotRunCard({ reason }: { reason: CannotRun }) {
  return (
    <div className="state-card" role="note">
      <Ban size={20} aria-hidden="true" />
      <div>
        <p className="state-title">{reason.code === "limit" ? "Not analysed" : "Cannot run"}</p>
        <p>{cannotRunText(reason.code)}.</p>
        {reason.detail && <code className="state-detail">{reason.detail}</code>}
      </div>
    </div>
  );
}

function Status({ report, progress, reason }: { report?: FunctionReport; progress?: Progress; reason?: CannotRun }) {
  const cannot = report?.cannotRun ?? reason;
  if (cannot) return <CannotRunCard reason={cannot} />;
  if (!report) {
    const run = progress?.inputsRun ?? 0;
    const planned = progress?.inputsPlanned ?? 0;
    return (
      <div className="state-card state-running" role="status">
        <Hourglass size={20} aria-hidden="true" />
        <div className="grow">
          <p className="state-title">{progress ? "Running both versions" : "Waiting to run"}</p>
          {progress && (
            <p>
              <span className="num">{formatCount(run)}</span> of <span className="num">{formatCount(planned)}</span>{" "}
              inputs, <span className="num">{formatCount(progress.groups)}</span>{" "}
              {progress.groups === 1 ? "change" : "changes"} so far
            </p>
          )}
          <RunTracks fraction={planned ? run / planned : 0} forks={progress?.groups ?? 0} />
        </div>
      </div>
    );
  }
  if (report.groups.length > 0) return null;
  return (
    <div className="state-card state-same" role="note">
      <CircleCheck size={20} aria-hidden="true" />
      <div>
        <p className="state-title">No behaviour change found</p>
        <p>
          Both versions gave the same answer on all <span className="num">{formatCount(report.inputsRun)}</span>{" "}
          inputs.
        </p>
      </div>
    </div>
  );
}

function RunFooter({ report, resolved }: { report: FunctionReport; resolved: { pkg: string; version: string }[] }) {
  const env = report.env;
  return (
    <dl className="run-footer">
      <div>
        <dt>Inputs</dt>
        <dd className="num">{formatCount(report.inputsRun)}</dd>
      </div>
      <div>
        <dt>Seed</dt>
        <dd className="num">{report.seed}</dd>
      </div>
      <div>
        <dt>Run time</dt>
        <dd className="num">{formatCount(report.ms)} ms</dd>
      </div>
      {env && (
        <>
          <div>
            <dt>Clock frozen at</dt>
            <dd className="num">{new Date(env.frozenNow).toISOString()}</dd>
          </div>
          <div>
            <dt>Time zone</dt>
            <dd>{env.timeZone}</dd>
          </div>
          <div>
            <dt>Locale</dt>
            <dd>{env.locale}</dd>
          </div>
        </>
      )}
      {resolved.length > 0 && (
        <div>
          <dt>Packages</dt>
          <dd className="mono">{resolved.map((r) => `${r.pkg}@${r.version}`).join(", ")}</dd>
        </div>
      )}
    </dl>
  );
}

export interface FunctionScreenProps {
  pair: FunctionPair;
  report?: FunctionReport;
  progress?: Progress;
  resolved: { pkg: string; version: string }[];
  children?: ReactNode;
}

export function FunctionScreen({ pair, report, progress, resolved, children }: FunctionScreenProps) {
  const changed = report ? report.inputsRun - report.agreed : 0;
  return (
    <section className="fn-screen" aria-labelledby={`fn-${pair.id}`}>
      <header className="fn-head">
        <p className="eyebrow fn-path">{pathOf(pair)}</p>
        <h2 id={`fn-${pair.id}`} className="fn-name">
          <code>{signature(pair)}</code>
        </h2>
        <p className="fn-tier faint">
          {pair.tier === 1 ? "Its own code changed" : "Its own code is the same; code it calls changed"}
          {pair.async ? " · async" : ""}
        </p>
        {report?.status === "ran" && (
          <dl className="fn-stats">
            <div>
              <dt>inputs checked</dt>
              <dd className="num">{formatCount(report.inputsRun)}</dd>
            </div>
            <div>
              <dt>gave different answers</dt>
              <dd className={changed ? "num accent" : "num"}>{formatCount(changed)}</dd>
            </div>
            <div>
              <dt>behaviour changes</dt>
              <dd className="num">{formatCount(report.groups.length)}</dd>
            </div>
          </dl>
        )}
      </header>
      <Status report={report} progress={progress} reason={pair.cannotRun} />
      {report?.status === "ran" && children}
      {report && report.inputsRun > 0 && <RunFooter report={report} resolved={resolved} />}
    </section>
  );
}
