// With `?record` in the address: once the verdict is in, "Download recording" saves what `scripts/record-gallery`
// turns into a gallery hero. The app loads this module only with `?record`, so it costs nothing otherwise.
import { recordingSchema } from "@unsaid/api";
import type { Recording } from "@unsaid/api";
import { Download } from "lucide-react";
import { verdictOf } from "../pipeline/index.ts";
import type { Analysis, AnalysisState } from "../pipeline/index.ts";

/**
 * `{ snapshot, steps, verdict, fn }` of a finished analysis. The verdict is the one a replay of the gallery file
 * starts from, with nothing marked intended; `fn` is the first function with an unsaid change, else the first one.
 */
export function recordingOf(state: AnalysisState, steps: Record<string, unknown>): Recording {
  const lead = state.functions.find((f) => f.labels.some((l) => l.label === "unsaid")) ?? state.functions[0];
  if (!state.snapshot || !lead) throw new Error("Nothing to record before the analysis has a snapshot and a function.");
  const verdict = verdictOf(state.functions.map((f) => ({ ...f, intended: [] })));
  return recordingSchema.parse({ snapshot: state.snapshot, steps, verdict, fn: lead.pair.name });
}

/**
 * Functions whose screen is the default one where the model should have written it: they ran and have groups, but the
 * screen step fell back (no answer, a refused or failed program). A replay of the gallery file would show those the same.
 */
export function withoutModelScreen(state: AnalysisState): string[] {
  return state.functions
    .filter((f) => f.report?.status === "ran" && f.report.groups.length > 0 && f.screen?.source !== "model")
    .map((f) => f.pair.name);
}

/** The download's name, `<owner>-<repo>-<n>.json`, in the characters a gallery slug allows. */
export const recordingName = ({ owner, repo, number }: { owner: string; repo: string; number: number }) =>
  `${`${owner}-${repo}-${number}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-")}.json`;

export default function Recorder({ state, analysis }: { state: AnalysisState; analysis: Analysis }) {
  if (state.stage !== "done" || !state.snapshot || state.functions.length === 0) return null;
  const name = recordingName(state.snapshot.ref);
  const download = () => {
    const text = `${JSON.stringify(recordingOf(state, analysis.recording()), null, 2)}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const missing = withoutModelScreen(state);
  return (
    <aside className={missing.length > 0 ? "recorder recorder-marked" : "recorder"} aria-label="Gallery recording">
      {missing.length > 0 && (
        <p className="recorder-note">
          Default screen, not the model's: <code>{missing.join(", ")}</code>. The gallery
          would show the standard layout for {missing.length === 1 ? "it" : "them"}; record again, or keep this one.
        </p>
      )}
      <button type="button" className="btn" onClick={download}>
        <Download size={16} aria-hidden="true" /> {missing.length > 0 ? "Download recording anyway" : "Download recording"}
      </button>
      <span className="faint mono">{name}</span>
    </aside>
  );
}
