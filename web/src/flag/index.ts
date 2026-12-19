// Flag: one behaviour group → a review comment and a test case, from templates. Pure: no model, no network,
// nothing is posted anywhere. The test expects the old output, so it passes on main and fails on the PR.
import { isTagged, show, toSource } from "@unsaid/codec";
import type { FunctionPair, Group, Outcome } from "@unsaid/core";

export interface FlagInput {
  prUrl: string;
  pair: FunctionPair;
  group: Group;
  /** Inputs run for the whole function. */
  inputsRun: number;
  /** The label step's answer; absent when the group was not checked against the PR text. */
  label?: { label: "described" | "unsaid"; quote: string | null };
}

const counts = new Intl.NumberFormat("en-US");

const said = (o: Outcome): string =>
  o.kind === "return"
    ? `returns \`${show(o.value)}\``
    : o.kind === "throw"
      ? `throws \`${o.message ? `${o.name}: ${o.message}` : o.name}\``
      : o.kind === "timeout"
        ? "does not finish within the time limit"
        : `is cut off by the sandbox (${o.reason.code})`;

const words = (label: FlagInput["label"]): string =>
  !label
    ? "It was not checked against the PR text."
    : label.label === "described"
      ? `The PR text describes it${label.quote ? `: "${label.quote}"` : "."}`
      : label.quote
        ? `The PR text does not mention it. It says: "${label.quote}"`
        : "The PR text does not mention it.";

/** Markdown for a review comment: what changed, on which input, how often, with the PR link. */
export function flagComment({ prUrl, pair, group, inputsRun, label }: FlagInput): string {
  const call = `${pair.name}(${group.minimal.args.map(show).join(", ")})`;
  const path = pair.new?.path ?? pair.old?.path ?? "";
  return [
    `**Behaviour change in \`${pair.name}\`** (\`${path}\`)`,
    "",
    `Running main and this PR side by side on ${counts.format(inputsRun)} generated inputs, ${counts.format(group.count)} give a different answer. ${words(label)}`,
    "",
    `Smallest input: \`${call}\``,
    `- main ${said(group.minimal.old)}`,
    `- this PR ${said(group.minimal.new)}`,
    ...(group.holds.length > 0 ? ["", `Every one of these inputs has: ${group.holds.join("; ")}.`] : []),
    "",
    "Is this change intended? If it is, could the description say so?",
    "",
    prUrl,
  ].join("\n");
}

/** The expectation on main's outcome. Invalid Date gets its own check: `toStrictEqual` treats two of them as different. */
function expectation(call: string, old: Outcome, awaited: boolean): string | null {
  if (old.kind === "throw") {
    return awaited
      ? `await expect(${call}).rejects.toThrow(${JSON.stringify(old.message)});`
      : `expect(() => ${call}).toThrow(${JSON.stringify(old.message)});`;
  }
  if (old.kind !== "return") return null;
  const value = old.value;
  const result = awaited ? `await ${call}` : call;
  if (isTagged(value) && value.$ === "date" && value.iso === null)
    return `expect(Number.isNaN((${result}).getTime())).toBe(true);`;
  return `expect(${result}).toStrictEqual(${toSource(value)});`;
}

/**
 * A vitest case that pins main's answer for the smallest input. `null` when main did not return or throw
 * (a time limit or a sandbox cut-off cannot be written as an expectation).
 */
export function flagTest({ pair, group }: FlagInput): string | null {
  const site = pair.old;
  if (!site) return null;
  const local = site.exportName === "default" ? pair.name : site.exportName;
  const call = `${local}(${group.minimal.args.map(toSource).join(", ")})`;
  const body = expectation(call, group.minimal.old, pair.async);
  if (!body) return null;
  const module = `./${site.path.replace(/\.(tsx?|jsx?|mjs)$/, "")}`;
  const imported = site.exportName === "default" ? local : `{ ${local} }`;
  return [
    'import { expect, test } from "vitest";',
    `import ${imported} from ${JSON.stringify(module)};`,
    "",
    `test(${JSON.stringify(`${pair.name} keeps main's answer for ${group.minimal.args.map(show).join(", ")}`)}, ${pair.async ? "async " : ""}() => {`,
    `  ${body}`,
    "});",
    "",
  ].join("\n");
}
