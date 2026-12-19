// Preview without a server: the real app, fed with fixture states that replay stage by stage, and a console that
// answers with small local versions of the example functions (our own code, written for the preview).
import { decode, encode } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import { sameOutcome } from "@unsaid/core";
import type { Outcome, ProbeResult } from "@unsaid/core";
import { stepKey } from "@unsaid/api";
import { defaultScreen, groupArgsSchema, groupMutationArgsSchema, probeArgsSchema } from "@unsaid/screen";
import { mount } from "../src/main.tsx";
import { functionBrief, groupBriefs, verdictOf } from "../src/pipeline/index.ts";
import type { AnalysisState, GalleryTile, Start } from "../src/main.tsx";
import { examples } from "./examples.ts";
import { states } from "./states.ts";

type Local = (...args: never[]) => unknown;

const money = (amount: number, digits?: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", ...(digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits }) }).format(amount);
const shift = (round: boolean) => (data: Uint8Array, amount: number) =>
  data.map((level, i) => (i % 4 === 3 ? level : Math.max(0, Math.min(255, (round ? Math.round : Math.trunc)(level + amount * 255)))));
const day = (check: boolean) => (text: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return new Date(Number.NaN);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return !check || (date.getUTCMonth() === mo - 1 && date.getUTCDate() === d) ? date : new Date(Number.NaN);
};
const groupBy = (ordered: boolean) => (rows: { name: string; size: number }[]) => {
  if (ordered) {
    const groups = new Map<number, string[]>();
    for (const row of rows) groups.set(row.size, [...(groups.get(row.size) ?? []), row.name]);
    return [...groups].map(([size, names]) => ({ size, names }));
  }
  const groups: Record<string, string[]> = {};
  for (const row of rows) (groups[String(row.size)] ??= []).push(row.name);
  return Object.entries(groups).map(([size, names]) => ({ size: Number(size), names }));
};
const plan = (digits?: number) => (total: number, months: number) => ({ months, monthly: money(total / months, digits), total: money(total, digits) });

const LOCAL: Record<string, [Local, Local]> = {
  "src/csv.ts#splitCsvLine": [
    (line: string) => {
      const fields = [""];
      let quoted = false;
      for (const c of line) {
        if (c === '"') quoted = !quoted;
        else if (c === "," && !quoted) fields.push("");
        else fields[fields.length - 1] += c;
      }
      return fields;
    },
    (line: string) => line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((f) => f.replaceAll('"', "")),
  ],
  "src/image.ts#adjustBrightness": [shift(false), shift(true)],
  "lib/payments.ts#formatCurrency": [(amount: number) => money(amount), (amount: number, digits = 0) => money(amount, digits)],
  "lib/payments.ts#planSummary": [plan(), plan(0)],
  "src/aggregation.ts#groupBySize": [groupBy(false), groupBy(true)],
  "src/dates.ts#parseDay": [day(true), day(false)],
  "src/net/config.ts#parsePort": [
    (value: string) => Number.parseInt(value, 10),
    (value: string) => {
      const n = Number(value);
      if (!Number.isInteger(n) || value.trim() === "") throw new RangeError("Port must be a whole number");
      return n;
    },
  ],
  "src/text/slug.ts#slugify": [
    (title: string) => title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"),
    (title: string) => title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"),
  ],
};

function call(f: Local, args: Encoded[]): Outcome {
  try {
    return { kind: "return", value: encode((f as (...a: unknown[]) => unknown)(...args.map(decode))) };
  } catch (thrown) {
    return thrown instanceof Error ? { kind: "throw", name: thrown.name, message: thrown.message } : { kind: "throw", name: "Thrown", message: String(thrown) };
  }
}

function probe(fnId: string, args: Encoded[]): Promise<ProbeResult> {
  const pair = LOCAL[fnId];
  if (!pair) return Promise.reject(new Error(`no preview version of ${fnId}`));
  const old = call(pair[0], args);
  const next = call(pair[1], args);
  return Promise.resolve({ old, new: next, same: sameOutcome(old, next) });
}

const withVerdict = (state: AnalysisState): AnalysisState =>
  state.stage === "done" ? { ...state, verdict: verdictOf(state.functions) } : state;

/** The frames a real run would stream before it reaches `final`. */
function frames(final: AnalysisState): AnalysisState[] {
  const snapshot = final.snapshot;
  const bare = final.functions.map((f) => ({ ...f, report: undefined, labels: [], progress: undefined }));
  const running = (share: number) =>
    final.functions.map((f) => {
      const planned = f.report?.inputsRun ?? 0;
      const groups = f.report?.groups ?? [];
      return { ...f, report: undefined, labels: [], progress: { functionId: f.pair.id, inputsRun: Math.round(planned * share), inputsPlanned: planned, diverged: 0, groups: share < 0.5 ? Math.min(1, groups.length) : groups.length } };
    });
  const first: AnalysisState = { stage: "fetch", functions: [], flagged: null };
  if (final.stage !== "done") return [first, final];
  return [
    first,
    { ...first, stage: "discover", snapshot },
    { ...first, stage: "build", snapshot, functions: bare },
    { ...first, stage: "plan", snapshot, functions: bare },
    { ...first, stage: "run", snapshot, functions: running(0.35) },
    { ...first, stage: "run", snapshot, functions: running(0.8) },
    // As in the pipeline, a screen comes after the labels.
    { ...first, stage: "label", snapshot, functions: final.functions.map((f) => ({ ...f, labels: [], screen: null })) },
    withVerdict(final),
  ];
}

const ALL = new Map<string, AnalysisState>([...examples, ...states].map(({ key, state }) => [key, state]));
const EXAMPLES = new Set(examples.map((e) => e.key));

/**
 * The model's screen step, stubbed for the examples: each function that ran with groups gets the default program as
 * the model's answer, kept under its step key the way the pipeline keeps it, so `?record` has a recording to save.
 * The other preview states keep the default screen, which `?record` names before its download.
 */
async function withModelScreens(state: AnalysisState): Promise<{ state: AnalysisState; steps: Record<string, unknown> }> {
  const steps: Record<string, unknown> = {};
  const snapshot = state.snapshot;
  const functions = await Promise.all(
    state.functions.map(async (f) => {
      const groups = f.report?.status === "ran" ? groupBriefs(f.report.groups) : [];
      if (!snapshot || groups.length === 0) return f;
      const fn = functionBrief(f.pair);
      const text = defaultScreen(fn, groups);
      steps[await stepKey("screen", { pr: snapshot.ref, headSha: snapshot.newSha, fn, groups })] = { text };
      return { ...f, screen: { text, streaming: false, source: "model" as const } };
    }),
  );
  return { state: { ...state, functions }, steps };
}

const start: Start = async (ref) => {
  const key = `${ref.owner}/${ref.repo}/${ref.number}`;
  const fixture: AnalysisState = ALL.get(key) ?? { stage: "failed", functions: [], flagged: null, error: { message: `The preview has no fixture for ${key}.` } };
  const { state: final, steps } = EXAMPLES.has(key) ? await withModelScreens(fixture) : { state: fixture, steps: {} };
  let current: AnalysisState = { stage: "fetch", functions: [], flagged: null };
  const listeners = new Set<(s: AnalysisState) => void>();
  const emit = (s: AnalysisState) => {
    current = s;
    for (const fn of listeners) fn(s);
  };
  const timers = frames(final).map((frame, i) => setTimeout(() => emit(frame), i * 320));
  return {
    subscribe: (fn) => {
      listeners.add(fn);
      fn(current);
      return () => listeners.delete(fn);
    },
    tools: {
      group: async (args) => {
        const { id } = groupArgsSchema.parse(args);
        for (const f of current.functions) {
          const group = f.report?.groups.find((g) => g.id === id);
          const label = f.labels.find((l) => l.groupId === id);
          if (group) return { ...group, intended: f.intended.includes(id), ...(label ? { label } : {}) };
        }
        return {};
      },
      probe: async (args) => {
        const { fn, args: values } = probeArgsSchema.parse(args);
        return probe(fn, values);
      },
      mark_intended: async (args) => {
        const { group } = groupMutationArgsSchema.parse(args);
        const functions = current.functions.map((f) =>
          f.report?.groups.some((g) => g.id === group)
            ? { ...f, intended: f.intended.includes(group) ? f.intended.filter((id) => id !== group) : [...f.intended, group] }
            : f,
        );
        emit(withVerdict({ ...current, functions }));
        return {};
      },
      flag: async (args) => {
        emit({ ...current, flagged: groupMutationArgsSchema.parse(args).group });
        return {};
      },
    },
    dismissFlag: () => emit({ ...current, flagged: null }),
    recording: () => steps,
    cancel: () => timers.forEach(clearTimeout),
  };
};

const gallery: GalleryTile[] = examples.map(({ state, fn, key }) => {
  const done = withVerdict(state);
  const snap = done.snapshot;
  if (!snap || !done.verdict) throw new Error("an example needs a snapshot and a verdict");
  const { changes, described, unsaid } = done.verdict;
  const slug = key.replaceAll(/[^a-z0-9]+/gi, "-").toLowerCase();
  return { slug, ref: snap.ref, title: snap.title, author: snap.author, fn, verdict: { changes, described, unsaid } };
});

const root = document.getElementById("root");
if (!root) throw new Error("preview.html has no #root element");
mount(root, { start, gallery });
