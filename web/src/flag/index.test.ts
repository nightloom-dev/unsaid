import type { FunctionPair, Group } from "@unsaid/core";
import { describe, expect, it } from "vitest";
import { flagComment, flagTest } from "./index.ts";

const pair: FunctionPair = {
  id: "src/dates.ts#parseDay",
  name: "parseDay",
  old: { path: "src/dates.ts", exportName: "parseDay" },
  new: { path: "src/dates.ts", exportName: "parseDay" },
  tier: 1,
  async: false,
  params: [{ name: "text", shape: { kind: "string" }, optional: false, typeText: "string" }],
  oldText: "",
  newText: "",
  literals: { numbers: [], strings: [] },
};
const group = (old: Group["minimal"]["old"]): Group => ({
  id: "7360d438",
  functionId: pair.id,
  kind: "value-changed",
  path: "$",
  count: 2,
  minimal: { args: ["2024-04-31"], old, new: { kind: "return", value: { $: "date", iso: "2024-05-01T00:00:00.000Z" } }, specIds: [] },
  examples: [],
  holds: [],
});

describe("flag", () => {
  it("writes a comment with the input, both outputs and the PR link", () => {
    const text = flagComment({ prUrl: "https://github.com/o/r/pull/1", pair, group: group({ kind: "return", value: "x" }), inputsRun: 1200 });
    for (const part of ['parseDay("2024-04-31")', 'returns `"x"`', "Date(2024-05-01T00:00:00.000Z)", "1,200", "https://github.com/o/r/pull/1"])
      expect(text).toContain(part);
  });

  it("pins main's output in the test, with its own check for Invalid Date", () => {
    const input = { prUrl: "", pair, inputsRun: 1 };
    expect(flagTest({ ...input, group: group({ kind: "return", value: [1, { $: "nan" }] }) })).toContain(
      'expect(parseDay("2024-04-31")).toStrictEqual([1, NaN]);',
    );
    expect(flagTest({ ...input, group: group({ kind: "return", value: { $: "date", iso: null } }) })).toContain(
      'expect(Number.isNaN((parseDay("2024-04-31")).getTime())).toBe(true);',
    );
    expect(flagTest({ ...input, group: group({ kind: "throw", name: "RangeError", message: "bad day" }) })).toContain(
      'expect(() => parseDay("2024-04-31")).toThrow("bad day");',
    );
    expect(flagTest({ ...input, group: group({ kind: "timeout" }) })).toBeNull();
  });
});
