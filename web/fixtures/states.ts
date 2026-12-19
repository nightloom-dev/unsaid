// Preview states other than the five examples: nothing changed, functions that cannot run, a stopped analysis,
// both limits, a run in progress, a PR with no functions. All written by hand; the repos are invented.
import type { FunctionPair, FunctionReport, Param } from "@unsaid/core";
import type { AnalysisState } from "../src/main.tsx";
import { fn, snapshot } from "./examples.ts";

const ENV = { timeZone: "Europe/Kyiv", locale: "en-US", frozenNow: 1_797_000_000_000 };
const text = (name: string): Param => ({ name, shape: { kind: "string" }, optional: false, typeText: "string" });

const pair = (path: string, name: string, params: Param[], cannotRun?: FunctionPair["cannotRun"]): FunctionPair => ({
  id: `${path}#${name}`,
  name,
  old: cannotRun?.code === "added" ? null : { path, exportName: name },
  new: { path, exportName: name },
  tier: 1,
  async: false,
  params,
  oldText: "",
  newText: "",
  literals: { numbers: [], strings: [] },
  ...(cannotRun ? { cannotRun } : {}),
});

const ran = (p: FunctionPair, inputsRun: number, groups: FunctionReport["groups"] = []): FunctionReport => ({
  functionId: p.id,
  status: "ran",
  inputsRun,
  agreed: inputsRun - groups.reduce((sum, g) => sum + g.count, 0),
  groups,
  env: ENV,
  seed: 3121,
  ms: 640,
});

const slugify = pair("src/text/slug.ts", "slugify", [text("title")]);
const parsePort = pair("src/net/config.ts", "parsePort", [text("value")]);
const portReport = ran(parsePort, 1180, [
  {
    id: "9a41c077",
    functionId: parsePort.id,
    kind: "now-throws",
    path: "$",
    count: 214,
    minimal: {
      args: [""],
      old: { kind: "return", value: { $: "nan" } },
      new: { kind: "throw", name: "RangeError", message: "Port must be a whole number" },
      specIds: ["value:type0"],
    },
    examples: [],
    holds: ["value is not a whole number"],
  },
]);
const blocked = (name: string, params: Param[], code: NonNullable<FunctionPair["cannotRun"]>["code"], detail: string) => {
  const p = pair("src/net/config.ts", name, params, { code, detail });
  return fn(p, { functionId: p.id, status: code === "limit" ? "not-analysed" : "cannot-run", cannotRun: { code, detail }, inputsRun: 0, agreed: 0, groups: [], env: null, seed: 0, ms: 0 });
};

const shas: [string, string] = ["6082725977a293836e7c65455bba488d99b3d4fc", "d7d3b157fd7781289c23c59ad24b47fdc3e65cef"];

export const states: { key: string; state: AnalysisState }[] = [
  {
    key: "preview/nothing/1",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot("preview", "nothing", 1, "Tidy up whitespace handling in slugify", "Reformats `slugify` and renames two locals.", "tidy-agent[bot]", shas, ["Tidy slugify"]),
      functions: [fn(slugify, ran(slugify, 1200))],
    },
  },
  {
    key: "preview/mixed/2",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot("preview", "mixed", 2, "Harden configuration loading", "Validates ports and moves file reading into one place.", "patch-pilot[bot]", shas, ["Validate ports", "Read config once"]),
      functions: [
        fn(parsePort, portReport, [{ groupId: "9a41c077", label: "unsaid", stance: "none", quote: null, source: null }]),
        blocked("readConfig", [text("path")], "file-system", "node:fs readFileSync"),
        blocked("mountBanner", [text("selector")], "dom", "document.querySelector"),
        blocked("retryWith", [{ name: "task", shape: { kind: "unsupported", reason: "a function" }, optional: false, typeText: "() => Promise<T>" }], "unsupported-param", "task: () => Promise<T>"),
        blocked("nextTicketId", [text("prefix")], "hidden-state", "answered differently to the same input twice"),
        blocked("formatHost", [text("host")], "added", "new in this pull request"),
        blocked("mergeEnv", [text("name")], "limit", "the run budget of this pull request was spent"),
      ],
      skipped: [
        { path: "src/config/__tests__/load-config-from-environment-and-files.test.ts", reason: "test file" },
        { path: "src/config/port.spec.ts", reason: "test file" },
      ],
    },
  },
  {
    key: "preview/failed/3",
    state: {
      stage: "failed",
      flagged: null,
      snapshot: snapshot("preview", "failed", 3, "Add left padding to invoice numbers", "", "patch-pilot[bot]", shas, ["Pad invoice numbers"]),
      functions: [],
      error: { message: "Could not load the package left-pad@1.3.0 from the CDN. It did not answer within 20 seconds." },
    },
  },
  {
    key: "preview/allowance/4",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot("preview", "allowance", 4, "Validate port numbers", "Rejects ports that are not whole numbers.", "patch-pilot[bot]", shas, ["Validate ports"]),
      functions: [fn(parsePort, portReport)],
      notice: { code: "allowance-spent", message: "Today's allowance for model steps is spent." },
    },
  },
  {
    key: "preview/github-limit/5",
    state: {
      stage: "failed",
      flagged: null,
      functions: [],
      error: { message: "GitHub's hourly limit for requests from this browser is reached. Try again in an hour; the examples need no GitHub requests." },
    },
  },
  {
    key: "preview/running/6",
    state: {
      stage: "run",
      flagged: null,
      snapshot: snapshot("preview", "running", 6, "Harden configuration loading", "Validates ports.", "patch-pilot[bot]", shas, ["Validate ports"]),
      functions: [
        { ...fn(parsePort, undefined), progress: { functionId: parsePort.id, inputsRun: 650, inputsPlanned: 1180, diverged: 118, groups: 1 } },
        { ...fn(slugify, undefined), progress: { functionId: slugify.id, inputsRun: 200, inputsPlanned: 1200, diverged: 0, groups: 0 } },
      ],
    },
  },
  {
    key: "preview/empty/7",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot("preview", "empty", 7, "Update the README", "Docs only.", "tidy-agent[bot]", shas, ["Docs"]),
      functions: [],
    },
  },
];
