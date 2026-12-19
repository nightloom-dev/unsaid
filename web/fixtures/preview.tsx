// Preview without a server: the real app, fed with fixture states that replay stage by stage, and a console that
// answers with small local versions of the example functions (our own code, written for the preview).
import { decode, encode } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import { sameOutcome } from "@unsaid/core";
import type { Outcome, ProbeResult } from "@unsaid/core";
import { mount } from "../src/main.tsx";
import type { AnalysisState, Start } from "../src/main.tsx";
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

function withVerdict(state: AnalysisState): AnalysisState {
  if (state.stage !== "done" || state.verdict) return state;
  const v = { changes: 0, described: 0, unsaid: 0, intended: 0, notChecked: 0, cannotRun: 0 };
  for (const f of state.functions) {
    if (f.report?.status !== "ran") v.cannotRun += 1;
    for (const g of f.report?.groups ?? []) {
      v.changes += 1;
      const label = f.labels.find((l) => l.groupId === g.id)?.label;
      if (f.intended.includes(g.id)) v.intended += 1;
      else if (label === "described") v.described += 1;
      else if (label === "unsaid") v.unsaid += 1;
      else v.notChecked += 1;
    }
  }
  return { ...state, verdict: v };
}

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
  if (final.stage !== "done") return [{ stage: "fetch", functions: [] }, final];
  return [
    { stage: "fetch", functions: [] },
    { stage: "discover", snapshot, functions: [] },
    { stage: "build", snapshot, functions: bare },
    { stage: "plan", snapshot, functions: bare },
    { stage: "run", snapshot, functions: running(0.35) },
    { stage: "run", snapshot, functions: running(0.8) },
    { stage: "label", snapshot, functions: final.functions.map((f) => ({ ...f, labels: [] })) },
    withVerdict(final),
  ];
}

const ALL = new Map<string, AnalysisState>([...examples, ...states].map(({ key, state }) => [key, state]));

const start: Start = (ref) => {
  const key = `${ref.owner}/${ref.repo}/${ref.number}`;
  const final = ALL.get(key) ?? { stage: "failed", functions: [], error: { code: "not-found", message: `The preview has no fixture for ${key}.` } };
  let current: AnalysisState = { stage: "fetch", functions: [] };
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
      probe: ({ fn, args }) => probe(fn, args),
      mark_intended: ({ group }) => {
        const functions = current.functions.map((f) =>
          f.report?.groups.some((g) => g.id === group)
            ? { ...f, intended: f.intended.includes(group) ? f.intended.filter((id) => id !== group) : [...f.intended, group] }
            : f,
        );
        emit(withVerdict({ ...current, functions, verdict: undefined }));
        return Promise.resolve();
      },
    },
    cancel: () => timers.forEach(clearTimeout),
  };
};

const gallery = examples.map(({ state, fn }) => {
  const done = withVerdict(state);
  const snap = done.snapshot;
  if (!snap || !done.verdict) throw new Error("an example needs a snapshot and a verdict");
  return { ref: snap.ref, url: snap.url, title: snap.title, author: snap.author, fn, verdict: done.verdict };
});

const root = document.getElementById("root");
if (!root) throw new Error("preview.html has no #root element");
mount(root, { start, gallery });
