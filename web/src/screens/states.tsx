// Whole-page states of an analysis: stopped, limit reached, nothing to run.
import { ArrowLeft, CircleSlash, Clock, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import type { AnalysisState } from "./pending-types.ts";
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

/** The analysis stopped: GitHub's or our daily limit, or any other reason, with the message as given. */
export function Stopped({ error, retry }: { error: NonNullable<AnalysisState["error"]>; retry: () => void }) {
  if (error.code === "allowance-spent")
    return (
      <StateBlock icon={<Clock size={22} />} title="Today's live allowance is spent">
        <p>
          Live analysis of new pull requests is limited per day so that it stays free for everyone. The examples need
          no allowance and still run in full.
        </p>
      </StateBlock>
    );
  if (error.code === "rate-limited")
    return (
      <StateBlock icon={<Clock size={22} />} title="GitHub's hourly limit is reached" retry={retry}>
        <p>
          GitHub answers a limited number of requests an hour from one browser without a sign-in, and the fallback could
          not take over. Try again later; the examples need no GitHub requests.
        </p>
      </StateBlock>
    );
  return (
    <StateBlock icon={<CircleSlash size={22} />} title="The analysis stopped" retry={retry}>
      <p>{error.message}</p>
    </StateBlock>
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
