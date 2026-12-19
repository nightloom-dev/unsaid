// One function's screen, built by code for now: a view per group chosen from the shape of the change,
// one control per parameter, and the flag sheet. The model-written OpenUI screen replaces the choice later.
import { isTagged } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import type { Group, Param, PrSnapshot } from "@unsaid/core";
import { useCallback, useEffect, useRef, useState } from "react";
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
  itemsOf,
} from "../views/index.ts";
import { FlagSheet } from "./flag-sheet.tsx";
import type { AnalysedFunction, AnalysisTools } from "./pending-types.ts";

const returned = (o: Group["minimal"]["old"]): Encoded | undefined => (o.kind === "return" ? o.value : undefined);
const isDate = (v: Encoded | undefined) => v !== undefined && isTagged(v) && v.$ === "date";
const flat = (items: Encoded[]) => items.every((i) => !Array.isArray(i) && (typeof i !== "object" || i === null || isTagged(i)));

/** The view that makes this group's change obvious at a glance. */
function GroupView({ group, timeZone }: { group: Group; timeZone: string }) {
  const a = returned(group.minimal.old);
  const b = returned(group.minimal.new);
  const la = itemsOf(group.minimal.old);
  const lb = itemsOf(group.minimal.new);
  if (group.kind === "order-changed") return <TwoLists group={group} />;
  if (isDate(a) || isDate(b)) return <Calendar group={group} timeZone={timeZone} />;
  if (typeof a === "string" && typeof b === "string") return <StringDiff group={group} />;
  if (la && lb && flat(la) && flat(lb)) return <CellGrid group={group} />;
  if (typeof a === "number" && typeof b === "number") return <BeforeAfterTable group={group} />;
  if (typeof a === "object" && a !== null && typeof b === "object" && b !== null) return <Tree group={group} />;
  return <ValueDiff group={group} />;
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

export function FunctionView({ fn, snapshot, tools }: { fn: AnalysedFunction; snapshot?: PrSnapshot; tools: AnalysisTools }) {
  const { pair, report } = fn;
  const groups = report?.groups ?? [];
  const [load, setLoad] = useState<{ args: Encoded[] | undefined; n: number }>({ args: undefined, n: 0 });
  const [flagged, setFlagged] = useState<Group | null>(null);
  const consoleBox = useRef<HTMLDivElement>(null);
  const probe = useCallback((args: Encoded[]) => tools.probe({ fn: pair.id, args }), [tools, pair.id]);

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
            {groups.map((group) => (
              <GroupCard
                key={group.id}
                group={group}
                label={fn.labels.find((l) => l.groupId === group.id)}
                intended={fn.intended.includes(group.id)}
                inputsRun={report?.inputsRun ?? 0}
                onLoad={runnable ? (args) => setLoad((prev) => ({ args, n: prev.n + 1 })) : undefined}
                onIntended={() => void tools.mark_intended({ group: group.id })}
                onFlag={() => setFlagged(group)}
              >
                <GroupView group={group} timeZone={report?.env?.timeZone ?? "UTC"} />
                {group.examples.length > 1 && (
                  <details className="more">
                    <summary>All examples ({group.examples.length})</summary>
                    <BeforeAfterTable group={group} />
                  </details>
                )}
              </GroupCard>
            ))}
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
      {flagged && report && (
        <FlagSheet
          input={{
            prUrl: snapshot?.url ?? "",
            pair,
            group: flagged,
            inputsRun: report.inputsRun,
            label: fn.labels.find((l) => l.groupId === flagged.id),
          }}
          onClose={() => setFlagged(null)}
        />
      )}
    </>
  );
}
