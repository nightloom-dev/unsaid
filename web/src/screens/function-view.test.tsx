// @vitest-environment happy-dom
// A function's program through react-lang's Renderer with our library: every component reaches its view, a program
// that fails lint gives way to the default one through the same Renderer, and a streamed program grows.
import type { FunctionReport, Param } from "@unsaid/core";
import { lint } from "@unsaid/screen";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { runs } from "../../fixtures/runs.ts";
import type { FunctionState, Tools } from "../pipeline/index.ts";
import { FunctionView } from "./function-view.tsx";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { pair, report } = runs.csv;
const [g0, g1] = report.groups.map((g) => g.id);
const ID = pair.id;

/** The pipeline's tools over one report, counting calls. */
function toolsFor(run: FunctionReport) {
  const calls: { tool: string; args: Record<string, unknown> }[] = [];
  const answer =
    (tool: string, result: (args: Record<string, unknown>) => unknown): Tools[string] =>
    async (args) => {
      calls.push({ tool, args });
      return result(args);
    };
  const tools: Tools = {
    group: answer("group", ({ id }) => {
      const group = run.groups.find((g) => g.id === id);
      return group ? { ...group, intended: false } : {};
    }),
    probe: answer("probe", () => ({ old: { kind: "return", value: ["a"] }, new: { kind: "return", value: ["b"] }, same: false })),
    mark_intended: answer("mark_intended", () => ({})),
    flag: answer("flag", () => ({})),
  };
  return { tools, calls };
}

const state = (text: string, streaming = false, source: "model" | "default" = "model", run = report, p = pair): FunctionState => ({
  pair: p,
  report: run,
  labels: [],
  screen: { text, streaming, source },
  intended: [],
  resolved: [],
});

let root: Root | null = null;
let host: HTMLElement;

async function show(fn: FunctionState, tools: Tools) {
  if (!root) {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  }
  await act(async () => root?.render(<FunctionView fn={fn} tools={tools} flagged={null} dismissFlag={() => {}} />));
  await settle();
}

/** Lets queries answer and the console's debounce fire. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 250)));
const count = (selector: string) => host.querySelectorAll(selector).length;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host.remove();
});

const CARDS = `root = FunctionScreen("${ID}", [c1, c2, c3, c4, c5, c6, c7, console, note])
g0 = Query("group", {id: "${g0}"}, {})
g1 = Query("group", {id: "${g1}"}, {})
i0 = Mutation("mark_intended", {group: "${g0}"})
f0 = Mutation("flag", {group: "${g0}"})
c1 = GroupCard(g0, "Splits into more items", BeforeAfterTable(g0), Action([@Run(i0), @Run(g0)]), @Run(f0))
c2 = GroupCard(g1, "Days", Calendar(g1))
c3 = GroupCard(g0, "Lists", TwoLists(g0))
c4 = GroupCard(g1, "Text", StringDiff(g1))
c5 = GroupCard(g0, "Cells", CellGrid(g0))
c6 = GroupCard(g1, "Tree", Tree(g1))
c7 = GroupCard(g0, "Value", ValueDiff(g0))
$line = null
probe = Query("probe", {fn: "${ID}", args: [$line]}, {})
console = Console("${ID}", [TextInput("line", $line)], probe)
note = Note("Quotes now split the line")`;

describe("a model program", () => {
  it("renders every component as its view, with the tools behind it", async () => {
    const known = { functionId: ID, groupIds: [g0 ?? "", g1 ?? ""], params: ["line"] };
    expect(lint(CARDS, known)).toEqual({ ok: true });
    const { tools, calls } = toolsFor(report);
    await show(state(CARDS), tools);

    expect(host.querySelector(".fn-program")?.getAttribute("data-source")).toBe("model");
    expect(count(".group-card:not(.group-pending)")).toBe(7);
    for (const view of [".ba-table", ".cal-view", ".tl-view", ".sd-view", ".cg-view", ".tree-view", ".console-box", ".note"]) {
      expect(count(view), view).toBeGreaterThan(0);
    }
    expect(host.textContent).toContain("Quotes now split the line");
    // The console wrote the first group's smallest input into $line, and the probe query read it.
    expect(calls.findLast((c) => c.tool === "probe")?.args).toEqual({ fn: ID, args: report.groups[0]?.minimal.args });
    expect(host.querySelector(".console-status")?.textContent).toContain("The versions differ on this input.");

    // "This is intended" runs the mark_intended mutation, then the group query again.
    const before = calls.filter((c) => c.tool === "group").length;
    const intend = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("This is intended"));
    await act(async () => intend?.click());
    await settle();
    expect(calls.filter((c) => c.tool === "mark_intended")).toEqual([{ tool: "mark_intended", args: { group: g0 } }]);
    expect(calls.filter((c) => c.tool === "group").length).toBeGreaterThan(before);
  });

  it("renders every console control for its parameter", async () => {
    const shapes: [string, Param["shape"], string][] = [
      ["n", { kind: "number" }, "NumberInput"],
      ["when", { kind: "date" }, "DateInput"],
      ["on", { kind: "boolean" }, "Toggle"],
      ["mode", { kind: "enum", name: "Mode", values: ["a", "b"] }, "Select"],
      ["items", { kind: "array", element: { kind: "number" } }, "ListInput"],
      ["raw", { kind: "unknown" }, "JsonInput"],
    ];
    const id = "src/form.ts#fill";
    const params = shapes.map(([name, shape]) => ({ name, shape, optional: false, typeText: "" }));
    const vars = shapes.map(([name]) => `$${name}`);
    const text = [
      `root = FunctionScreen("${id}", [console])`,
      ...vars.map((v) => `${v} = null`),
      `probe = Query("probe", {fn: "${id}", args: [${vars.join(", ")}]}, {})`,
      `console = Console("${id}", [${shapes.map(([name, , view]) => `${view}("${name}", $${name})`).join(", ")}], probe)`,
    ].join("\n");
    const run: FunctionReport = { ...report, functionId: id, groups: [], agreed: report.inputsRun };
    expect(lint(text, { functionId: id, groupIds: [], params: shapes.map(([name]) => name) })).toEqual({ ok: true });
    const { tools, calls } = toolsFor(run);
    await show(state(text, false, "model", run, { ...pair, id, params }), tools);

    expect(host.querySelector(".fn-program")?.getAttribute("data-source")).toBe("model");
    for (const [name] of shapes) expect(host.querySelector(".console-controls")?.textContent).toContain(name);
    expect(count(".console-controls input, .console-controls textarea, .console-controls select, .console-controls button")).toBeGreaterThanOrEqual(6);
    // Each $variable holds its parameter's default, in parameter order.
    expect(calls.findLast((c) => c.tool === "probe")?.args).toEqual({ fn: id, args: [0, { $: "date", iso: null }, false, "a", [], null] });
  });
});

describe("a program that fails", () => {
  it("gives way to the default program, rendered through the same Renderer", async () => {
    const { tools, calls } = toolsFor(report);
    await show(state(`${CARDS}\nextra = Chart(g0)`), tools);

    expect(host.querySelector(".fn-program")?.getAttribute("data-source")).toBe("default");
    expect(count(".group-card:not(.group-pending)")).toBe(report.groups.length);
    expect(count(".console-box")).toBe(1);
    // The cards got their groups from Query("group"): the Renderer ran the default program.
    expect(new Set(calls.filter((c) => c.tool === "group").map((c) => c.args["id"]))).toEqual(new Set([g0, g1]));
  });
});

describe("a streamed program", () => {
  it("grows as lines arrive, and its views fill in when the stream ends", async () => {
    const { tools } = toolsFor(report);
    const lines = CARDS.split("\n");
    await show(state(lines.slice(0, 6).join("\n"), true), tools);
    expect(count(".group-card")).toBe(1);
    // Queries wait for the stream to end: the card holds its place.
    expect(count(".group-pending")).toBe(1);

    await show(state(lines.slice(0, 9).join("\n"), true), tools);
    expect(count(".group-card")).toBe(4);

    await show(state(CARDS), tools);
    expect(count(".group-card:not(.group-pending)")).toBe(7);
    expect(count(".console-box")).toBe(1);
  });
});
