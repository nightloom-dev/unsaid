// The five preview examples: made-up pull requests (repos, titles, texts, authors and SHAs are invented) around the
// engine's real runs of its own hero pairs, plus labels written by hand. Nothing here comes from a real pull request.
import type { FunctionPair, FunctionReport, PrSnapshot } from "@unsaid/core";
import type { Label } from "@unsaid/api";
import type { AnalysisState, FunctionState } from "../src/main.tsx";
import { runs } from "./runs.ts";

const ENV = { timeZone: "Europe/Kyiv", locale: "en-US", frozenNow: 1_797_000_000_000 };

export const snapshot = (
  owner: string,
  repo: string,
  number: number,
  title: string,
  body: string,
  author: string,
  [oldSha, newSha]: [string, string],
  commits: string[],
): PrSnapshot => ({
  ref: { owner, repo, number },
  url: `https://github.com/${owner}/${repo}/pull/${number}`,
  title,
  body,
  author,
  merged: true,
  oldSha,
  newSha,
  commits: commits.map((message, i) => ({ sha: `${newSha.slice(0, 32)}${String(i).padStart(8, "0")}`, message })),
  files: [],
});

export const fn = (pair: FunctionPair, report: FunctionReport | undefined, labels: Label[] = []): FunctionState => ({
  pair,
  report,
  labels,
  screen: { text: "", streaming: false, source: "default" },
  intended: [],
  resolved: [],
});

const label = (
  groupId: string,
  value: "described" | "unsaid",
  stance: Label["stance"],
  quote: string | null,
  source: Label["source"] = quote ? "body" : null,
): Label => ({ groupId, label: value, stance, quote, source });

const group = (key: keyof typeof runs, i: number) => runs[key].report.groups[i]?.id ?? "";

// A second function in the currency example, written by hand, so the preview also shows a nested result.
const planPair: FunctionPair = {
  id: "lib/payments.ts#planSummary",
  name: "planSummary",
  old: { path: "lib/payments.ts", exportName: "planSummary" },
  new: { path: "lib/payments.ts", exportName: "planSummary" },
  tier: 2,
  async: false,
  params: [
    { name: "total", shape: { kind: "number" }, optional: false, typeText: "number" },
    { name: "months", shape: { kind: "number" }, optional: false, typeText: "number" },
  ],
  oldText: "",
  newText: "",
  literals: { numbers: [1, 12], strings: [] },
};
const plan = (total: number, months: number, cents: boolean) => {
  const money = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", ...(cents ? {} : { maximumFractionDigits: 0, minimumFractionDigits: 0 }) }).format(n);
  return { months, monthly: money(total / months), total: money(total) };
};
const planExample = (total: number, months: number) => ({
  args: [total, months],
  old: { kind: "return" as const, value: plan(total, months, true) },
  new: { kind: "return" as const, value: plan(total, months, false) },
  specIds: ["total:literal0", "months:literal1"],
});
const planReport: FunctionReport = {
  functionId: planPair.id,
  status: "ran",
  inputsRun: 1200,
  agreed: 0,
  groups: [
    {
      id: "5d0c19a2",
      functionId: planPair.id,
      kind: "text-changed",
      path: "$.monthly",
      count: 1200,
      minimal: planExample(0, 1),
      examples: [planExample(5000, 12), planExample(1250.5, 3), planExample(99.99, 1), planExample(0, 1)],
      holds: [],
    },
  ],
  env: ENV,
  seed: 2725471958,
  ms: 188,
};

export const examples: { key: string; state: AnalysisState; fn: string }[] = [
  {
    key: "northwind-labs/storm-desk/412",
    fn: "splitCsvLine",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot(
        "northwind-labs",
        "storm-desk",
        412,
        "Speed up CSV line splitting with a single regular expression",
        "Replaces the character loop in `splitCsvLine` with one split on a regular expression. Large report files parse about three times faster.\n\nThis is a pure refactor: no user-facing behaviour changes.",
        "patch-pilot[bot]",
        ["20ec1fff4f88d282bdd386fd76e3f65702417611", "ed66b84ae3c70dba0ae398b2007ae57d1355dac5"],
        ["Use a regular expression in splitCsvLine"],
      ),
      functions: [
        fn(runs.csv.pair, runs.csv.report, [
          label(group("csv", 0), "unsaid", "denies", "no user-facing behaviour changes"),
          label(group("csv", 1), "unsaid", "denies", "no user-facing behaviour changes"),
        ]),
      ],
    },
  },
  {
    key: "pixelkit/imagery/88",
    fn: "adjustBrightness",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot(
        "pixelkit",
        "imagery",
        88,
        "Round channel values in adjustBrightness",
        "Channel values are now rounded to the nearest level instead of being cut off, so a small brightness step no longer leaves some pixels one level darker.",
        "tidy-agent[bot]",
        ["09bbc41b3871f3c0370ce0c948167bcb2ba8bb8f", "964e1315923a6bbecc9fc6397c1424c646973512"],
        ["Round instead of truncating in adjustBrightness"],
      ),
      functions: [
        fn(runs.brightness.pair, runs.brightness.report, [
          label(group("brightness", 0), "described", "mentions", "Channel values are now rounded to the nearest level instead of being cut off"),
        ]),
      ],
    },
  },
  {
    key: "ledgerline/billing/1290",
    fn: "formatCurrency",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot(
        "ledgerline",
        "billing",
        1290,
        "Move currency formatting into a shared formatMoney helper",
        "Extracts the repeated `Intl.NumberFormat` calls into `formatMoney` and re-exports it from the payments module.\n\nOutput is identical for all existing callers.",
        "refactor-runner[bot]",
        ["9030bcc0d26a7068a288988eb9894595ab8b1ece", "3d71e9f662356249d52b944b45c00cb3cc0ea779"],
        ["Add formatMoney", "Use formatMoney in payments"],
      ),
      functions: [
        fn(runs.currency.pair, runs.currency.report, [
          label(group("currency", 0), "unsaid", "denies", "Output is identical for all existing callers."),
        ]),
        fn(planPair, planReport),
      ],
    },
  },
  {
    key: "tablekit/aggregate/57",
    fn: "groupBySize",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot(
        "tablekit",
        "aggregate",
        57,
        "Collect group-by buckets in a Map",
        "Switches the bucket store in `groupBySize` from a plain object to a `Map`. Groups now come out in the order their first row appears.",
        "patch-pilot[bot]",
        ["0b6fd1f1c20a437fbdb1147d8aac1c611f441e69", "8cdce8b000c8b587dd6859c60fb56e823c984e90"],
        ["Use a Map for buckets"],
      ),
      functions: [
        fn(runs.group.pair, runs.group.report, [
          label(group("group", 0), "described", "mentions", "Groups now come out in the order their first row appears."),
        ]),
      ],
    },
  },
  {
    key: "harbor-crm/portal/203",
    fn: "parseDay",
    state: {
      stage: "done",
      flagged: null,
      snapshot: snapshot(
        "harbor-crm",
        "portal",
        203,
        "Simplify parseDay",
        "Drops the manual month and day check in `parseDay`, since `Date.UTC` builds the date from the same parts.",
        "tidy-agent[bot]",
        ["6bb297a81a4d0b888159727c94735d444acaafe8", "0b43edbcd77ed951c4b341d29055929294048bef"],
        ["Simplify parseDay", "Remove the day check"],
      ),
      functions: [fn(runs.date.pair, runs.date.report, [label(group("date", 0), "unsaid", "none", null)])],
    },
  },
];
