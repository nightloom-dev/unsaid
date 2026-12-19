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
  return (
    <aside className="recorder" aria-label="Gallery recording">
      <button type="button" className="btn" onClick={download}>
        <Download size={16} aria-hidden="true" /> Download recording
      </button>
      <span className="faint mono">{name}</span>
    </aside>
  );
}
