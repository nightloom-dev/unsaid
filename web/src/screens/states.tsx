// States of an analysis: stopped, nothing to run, the notice when a model step was not available, and the files not read.
import { ArrowLeft, CircleSlash, Clock, FileX, Info, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import type { AnalysisState } from "../pipeline/index.ts";
import { formatCount } from "../views/index.ts";
import { RouteLink } from "./route.tsx";

function StateBlock({ icon, title, children, retry }: { icon: ReactNode; title: string; children: ReactNode; retry?: () => void }) {
  return (
    <section className="page-state card rise" aria-labelledby="state-title">
      <span className="page-state-icon" aria-hidden="true">
        {icon}
      </span>
      <h2 id="state-title">{title}</h2>
      <div className="dim page-state-text">{children}</div>
      <div className="page-state-actions">
        {retry && (
          <button type="button" className="btn" onClick={retry}>
            <RotateCcw size={16} aria-hidden="true" /> Try again
          </button>
        )}
        <RouteLink route={{ pr: null, fn: null }} className="btn btn-quiet">
          <ArrowLeft size={16} aria-hidden="true" /> Open an example instead
        </RouteLink>
      </div>
    </section>
  );
}

/** The analysis stopped (the pull request could not be read, discovery failed, …), with the pipeline's message. */
export function Stopped({ error, retry }: { error: NonNullable<AnalysisState["error"]>; retry: () => void }) {
  return (
    <StateBlock icon={<CircleSlash size={22} />} title="The analysis stopped" retry={retry}>
      <p>{error.message}</p>
    </StateBlock>
  );
}

/** A model step was not available; the runs went on, so every number on the page still holds. */
export function Notice({ notice }: { notice: NonNullable<AnalysisState["notice"]> }) {
  const spent = notice.code === "allowance-spent";
  return (
    <aside className="notice" aria-labelledby="notice-title">
      {spent ? <Clock size={18} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
      <div>
        <p id="notice-title" className="notice-title">
          {spent ? "Today's live allowance for the model is spent" : "A model step was not available"}
        </p>
        <p className="dim">
          {spent ? "Live analysis is limited per day so that it stays free. " : `${notice.message} `}
          Both versions still ran on every input. Changes are marked not checked where the pull request text was not
          read, and each screen uses the standard layout. The examples need no allowance.
        </p>
      </div>
    </aside>
  );
}

export function NothingToRun() {
  return (
    <StateBlock icon={<CircleSlash size={22} />} title="No changed functions to run">
      <p>
        This pull request changes no exported functions in TypeScript or JavaScript files, so there is nothing to run
        side by side.
      </p>
    </StateBlock>
  );
}

/** Changed files discovery did not read (test files, over the file limit), each with its reason. */
export function SkippedFiles({ skipped }: { skipped: NonNullable<AnalysisState["skipped"]> }) {
  return (
    <aside className="notice skipped" aria-labelledby="skipped-title">
      <FileX size={18} aria-hidden="true" />
      <details>
        <summary id="skipped-title" className="notice-title">
          <span className="num">{formatCount(skipped.length)}</span> changed {skipped.length === 1 ? "file" : "files"} not analysed
        </summary>
        <ul className="skipped-list dim">
          {skipped.map((file) => (
            <li key={file.path}>
              <code>{file.path}</code>: {file.reason}
            </li>
          ))}
        </ul>
      </details>
    </aside>
  );
}
