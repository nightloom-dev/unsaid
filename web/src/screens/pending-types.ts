// Types the screens need from modules that are not on main yet. Each block names its owner; when the owner
// lands, replace the block with an import from it (one change per block).
import type { Encoded } from "@unsaid/codec";
import type { FunctionPair, FunctionReport, PrRef, PrSnapshot, ProbeResult, Progress } from "@unsaid/core";

// ---- packages/api (stream C): `Label` ----
export interface Label {
  groupId: string;
  label: "described" | "unsaid";
  stance: "mentions" | "denies" | "none";
  quote: string | null;
  source: "title" | "body" | "commit" | null;
  commitSha?: string;
}

// ---- web/src/pipeline (stream C): `Stage`, `AnalysisState`, `start` ----
export type Stage = "fetch" | "discover" | "build" | "plan" | "run" | "label" | "screen" | "done" | "failed";

export interface AnalysedFunction {
  pair: FunctionPair;
  report?: FunctionReport;
  /** Not in the map yet: the last `Progress` of the run while it goes, for the live counters. */
  progress?: Progress;
  labels: Label[];
  screen: { text: string; streaming: boolean; source: "model" | "default" };
  /** Group ids the user marked as intended. */
  intended: string[];
  resolved: { pkg: string; version: string }[];
}

export interface AnalysisState {
  stage: Stage;
  snapshot?: PrSnapshot;
  functions: AnalysedFunction[];
  verdict?: { changes: number; described: number; unsaid: number; intended: number; notChecked: number; cannotRun: number };
  /** The map leaves the shape open. `code` is an api error code (`allowance-spent`, …) or `rate-limited` for GitHub. */
  error?: { code: string; message: string };
}

/** The tools the screens call directly until the OpenUI renderer calls them. */
export interface AnalysisTools {
  probe: (args: { fn: string; args: Encoded[] }) => Promise<ProbeResult>;
  /** The map names only `mark_intended`; the screens treat a second call on the same group as undo. */
  mark_intended: (args: { group: string }) => Promise<void>;
}

export interface Analysis {
  subscribe: (fn: (state: AnalysisState) => void) => () => void;
  tools: AnalysisTools;
  cancel: () => void;
}

/** `start` of the pipeline with the mode chosen by the caller (gallery file or live). */
export type Start = (ref: PrRef) => Analysis;

// ---- packages/api gallery files + web/public/gallery (stream C): what a landing tile shows ----
export interface GalleryTile {
  ref: PrRef;
  url: string;
  title: string;
  author: string;
  /** The function the tile leads with. */
  fn: string;
  verdict: { changes: number; described: number; unsaid: number };
}
