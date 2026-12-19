// One function's screen, rendered directly for now with the rules of packages/screen `defaultScreen`: a view per
// group from the kind of change and the returned values, a control per parameter kind, and the flag sheet.
// The OpenUI Renderer over `fn.screen.text` takes this over once the views are wrapped for it.
import { isTagged } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import type { Group, Param, PrSnapshot } from "@unsaid/core";
import { isProbeResult } from "@unsaid/screen";
import type { FunctionState, Tools } from "../pipeline/index.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  BeforeAfterTable,
  Calendar,
  CellGrid,
  Console,
  DateInput,
  FunctionScreen,
  GroupCard,
  JsonInput,
  ListInput,
  NumberInput,
  Select,
  StringDiff,
  TextInput,
  Toggle,
  Tree,
  TwoLists,
  ValueDiff,
} from "../views/index.ts";
import { FlagSheet } from "./flag-sheet.tsx";

/** Calls a tool the way a screen program does; a missing tool answers like one still loading. */
const call = (tools: Tools, name: string, args: Record<string, unknown>) => tools[name]?.(args) ?? Promise.resolve({});

const isPlainObject = (v: Encoded) => typeof v === "object" && v !== null && !Array.isArray(v) && !isTagged(v);

/** The view for a group, by the same rules and in the same order as `defaultScreen`. */
function viewOf(group: Group, timeZone: string | undefined): { view: ReactNode; table: boolean } {
  const values = [group.minimal.old, group.minimal.new].flatMap((o) => (o.kind === "return" ? [o.value] : []));
  const table = { view: <BeforeAfterTable group={group} />, table: true };
  const other = (view: ReactNode) => ({ view, table: false });
  if (values.some((v) => isTagged(v) && v.$ === "date")) return other(<Calendar group={group} timeZone={timeZone} />);
  if (group.kind === "order-changed") return other(<TwoLists group={group} />);
  if (group.kind === "number-changed") return table;
  if (values.some((v) => Array.isArray(v) && v.every((item) => typeof item === "string"))) return other(<CellGrid group={group} />);
  if (values.some((v) => typeof v === "string")) return other(<StringDiff group={group} />);
  if (values.some(isPlainObject)) return other(<Tree group={group} />);
  if (values.length > 0 && values.every((v) => typeof v === "number" || typeof v === "boolean")) return table;
  return other(<ValueDiff group={group} />);
}

function Control({ param }: { param: Param }) {
  const shape = param.shape;
  const literal = (s: Param["shape"]) => ["literal", "null", "undefined", "boolean", "enum"].includes(s.kind);
  switch (shape.kind) {
    case "string":
      return <TextInput param={param.name} />;
    case "number":
      return <NumberInput param={param.name} />;
    case "boolean":
      return <Toggle param={param.name} />;
    case "date":
      return <DateInput param={param.name} />;
    case "enum":
    case "literal":
      return <Select param={param.name} />;
    case "union":
      return shape.options.every(literal) ? <Select param={param.name} /> : <JsonInput param={param.name} />;
    case "bytes":
      return <ListInput param={param.name} />;
    case "array":
    case "set":
      return ["string", "number"].includes(shape.element.kind) ? <ListInput param={param.name} /> : <JsonInput param={param.name} />;
    default:
      return <JsonInput param={param.name} />;
  }
}

interface FunctionViewProps {
  fn: FunctionState;
  snapshot?: PrSnapshot;
  tools: Tools;
  /** The group whose flag sheet the `flag` tool opened (`AnalysisState.flagged`). */
  flagged: string | null;
}

export function FunctionView({ fn, snapshot, tools, flagged }: FunctionViewProps) {
  const { pair, report } = fn;
  const groups = report?.groups ?? [];
  const [load, setLoad] = useState<{ args: Encoded[] | undefined; n: number }>({ args: undefined, n: 0 });
  const [sheet, setSheet] = useState<string | null>(null);
  const consoleBox = useRef<HTMLDivElement>(null);
  const probe = useCallback(
    (args: Encoded[]) => call(tools, "probe", { fn: pair.id, args }).then((r) => (isProbeResult(r) ? r : null)),
    [tools, pair.id],
  );

  // A flag from a screen program opens the sheet too. Closing is local until the pipeline can clear `flagged`.
  useEffect(() => setSheet(flagged), [flagged]);
  const open: Group | undefined = groups.find((g) => g.id === sheet);

  useEffect(() => {
    if (load.n === 0) return;
    consoleBox.current?.scrollIntoView({ block: "start" });
    consoleBox.current?.querySelector<HTMLElement>("input, textarea, select")?.focus({ preventScroll: true });
  }, [load.n]);

  const runnable = report?.status === "ran" && pair.params.length > 0;
  return (
    <>
      <FunctionScreen pair={pair} report={report} progress={fn.progress} resolved={fn.resolved}>
        {groups.length > 0 && (
          <div className="groups">
            {groups.map((group) => {
              const { view, table } = viewOf(group, report?.env?.timeZone);
              const label = fn.labels.find((l) => l.groupId === group.id);
              return (
                <GroupCard
                  key={group.id}
                  group={{ ...group, ...(label ? { label } : {}), intended: fn.intended.includes(group.id) }}
                  view={view}
                  inputsRun={report?.inputsRun}
                  load={runnable ? (args) => setLoad((prev) => ({ args, n: prev.n + 1 })) : undefined}
                  intend={() => void call(tools, "mark_intended", { group: group.id })}
                  flag={() => {
                    setSheet(group.id);
                    void call(tools, "flag", { group: group.id });
                  }}
                >
                  {!table && group.examples.length > 1 && (
                    <details className="more">
                      <summary>All examples ({group.examples.length})</summary>
                      <BeforeAfterTable group={group} />
                    </details>
                  )}
                </GroupCard>
              );
            })}
          </div>
        )}
        {runnable && (
          <div ref={consoleBox} className="console-box">
            <Console key={load.n} pair={pair} probe={probe} initial={load.n === 0 ? groups[0]?.minimal.args : load.args}>
              {pair.params.map((param) => (
                <Control key={param.name} param={param} />
              ))}
            </Console>
          </div>
        )}
      </FunctionScreen>
      {open && report && (
        <FlagSheet
          input={{
            prUrl: snapshot?.url ?? "",
            pair,
            group: open,
            inputsRun: report.inputsRun,
            label: fn.labels.find((l) => l.groupId === open.id),
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
}
