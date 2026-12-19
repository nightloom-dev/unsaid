// The react-lang library: each view spec of packages/screen with the component that renders it. The Renderer hands a
// component its evaluated arguments: ids, the results of `Query("group")` and `Query("probe")`, action plans and
// $variable bindings. These adapters turn them into the props of the views; what a program cannot carry (the function's
// run, the console's starting input) comes from `ScreenContext`, which the host fills.
import type { Encoded } from "@unsaid/codec";
import type { FunctionPair, FunctionReport, Progress } from "@unsaid/core";
import {
  createLibrary,
  defineComponent,
  isReactiveAssign,
  useDataSources,
  useSetFieldValue,
  useTriggerAction,
} from "@openuidev/react-lang";
import type { ComponentRenderer } from "@openuidev/react-lang";
import { isGroupResult, isProbeResult, ROOT, views as specs } from "@unsaid/screen";
import type { ViewName, ViewProps } from "@unsaid/screen";
import { createContext, useContext } from "react";
import type { ComponentType } from "react";
import { ForkGlyph } from "../styles/tracks.tsx";
import { Calendar } from "./calendar.tsx";
import { CellGrid } from "./cell-grid.tsx";
import { Console } from "./console.tsx";
import { DateInput, JsonInput, ListInput, NumberInput, Select, TextInput, Toggle } from "./controls.tsx";
import { FunctionScreen } from "./function-screen.tsx";
import { GroupCard } from "./group-card.tsx";
import { StringDiff } from "./string-diff.tsx";
import { BeforeAfterTable } from "./table.tsx";
import { Tree } from "./tree.tsx";
import { TwoLists } from "./two-lists.tsx";
import { ValueDiff } from "./value-diff.tsx";
import { Note } from "./value.tsx";

/** What the host knows about the function whose program is rendered. */
export interface ScreenData {
  pair: FunctionPair;
  report: FunctionReport;
  progress?: Progress;
  resolved: { pkg: string; version: string }[];
  /** The console's starting arguments; `n` changes when the user loads another input. */
  load: { args: Encoded[] | undefined; n: number };
  /** "Load this input": puts a group's smallest input into the console. */
  setLoad: (args: Encoded[]) => void;
}

export const ScreenContext = createContext<ScreenData | null>(null);

function useScreen(): ScreenData {
  const screen = useContext(ScreenContext);
  if (!screen) throw new Error("A screen program renders only inside a ScreenContext");
  return screen;
}

/** A component's arguments as the Renderer passes them: while a program streams, any of them may still be missing. */
type Adapter<N extends ViewName> = ComponentRenderer<ViewProps<N>>;

const groupView =
  (View: ComponentType<{ group: Parameters<typeof BeforeAfterTable>[0]["group"] }>): Adapter<"CellGrid"> =>
  ({ props }) =>
    isGroupResult(props.group) ? <View group={props.group} /> : null;

/** A card whose group query has not answered: while the program streams, or for a moment after. */
function PendingCard({ title }: { title?: string }) {
  return (
    <article className="group-card group-pending" aria-busy="true">
      <header className="group-head">
        <ForkGlyph />
        <h3 className="group-title">{title}</h3>
      </header>
      <p className="faint">Reading the run of this change…</p>
    </article>
  );
}

const adapters: { [N in ViewName]: Adapter<N> } = {
  FunctionScreen: ({ props, renderNode }) => {
    const { pair, report, progress, resolved } = useScreen();
    return (
      <FunctionScreen pair={pair} report={report} progress={progress} resolved={resolved}>
        <div className="groups">{renderNode(props.children)}</div>
      </FunctionScreen>
    );
  },
  GroupCard: ({ props, renderNode }) => {
    const { pair, report, setLoad } = useScreen();
    const trigger = useTriggerAction();
    const { group, title, view, intend, flag } = props;
    if (!isGroupResult(group)) return <PendingCard title={title} />;
    const run = (plan: typeof intend) => (plan ? () => void trigger(title ?? "", undefined, plan) : undefined);
    const table = view?.typeName === "BeforeAfterTable";
    return (
      <GroupCard
        group={group}
        title={title}
        view={renderNode(view)}
        inputsRun={report.inputsRun}
        load={pair.params.length > 0 ? setLoad : undefined}
        intend={run(intend)}
        flag={run(flag)}
      >
        {!table && group.examples.length > 1 && (
          <details className="more">
            <summary>All examples ({group.examples.length})</summary>
            <BeforeAfterTable group={group} />
          </details>
        )}
      </GroupCard>
    );
  },
  BeforeAfterTable: groupView(BeforeAfterTable),
  Calendar: ({ props }) => {
    const { report } = useScreen();
    return isGroupResult(props.group) ? <Calendar group={props.group} timeZone={report.env?.timeZone} /> : null;
  },
  TwoLists: groupView(TwoLists),
  StringDiff: groupView(StringDiff),
  CellGrid: groupView(CellGrid),
  Tree: groupView(Tree),
  ValueDiff: groupView(ValueDiff),
  Console: ({ props, renderNode }) => {
    const { pair, load } = useScreen();
    const setField = useSetFieldValue();
    const sources = useDataSources();
    if (pair.params.length === 0) return null;
    // Each parameter's value goes into the $variable its control is bound to; lint has checked that the probe
    // query reads the same $variables in parameter order. Stored the way form fields are, so a value that is an
    // object with a `value` key (an encoded bigint) is read back whole.
    const controls = props.controls ?? [];
    const targets = pair.params.map((p) => {
      const bound = controls.find((c) => c?.props.param === p.name)?.props.value;
      return isReactiveAssign(bound) ? bound.target : null;
    });
    const result: unknown = props.result;
    const failed = typeof result === "object" && result !== null && "failed" in result ? String(result.failed) : undefined;
    const running = Object.values(sources?.queries ?? {}).some((q) => q.toolName === "probe" && q.loading);
    return (
      <div className="console-box">
        <Console
          key={load.n}
          pair={pair}
          initial={load.args}
          onValues={(values) =>
            values.forEach((value, i) => {
              const target = targets[i];
              if (target) setField(undefined, undefined, target, value, false);
            })
          }
          result={isProbeResult(result) ? result : null}
          running={running}
          failed={failed}
        >
          {renderNode(controls)}
        </Console>
      </div>
    );
  },
  TextInput: control(TextInput),
  NumberInput: control(NumberInput),
  DateInput: control(DateInput),
  Toggle: control(Toggle),
  Select: control(Select),
  ListInput: control(ListInput),
  JsonInput: control(JsonInput),
  Note: ({ props }) => (props.text ? <Note text={props.text} /> : null),
};

/** A console control. It edits the console's value of its parameter; the console writes it to the $variable. */
function control(View: ComponentType<{ param: string }>): Adapter<"TextInput"> {
  return ({ props }) => {
    const { pair } = useScreen();
    return pair.params.some((p) => p.name === props.param) ? <View param={props.param} /> : null;
  };
}

// TypeScript cannot pair specs[name] with adapters[name] for a name it does not know; the map above is typed per name.
const define = (name: ViewName) =>
  defineComponent<(typeof specs)[ViewName]["props"]>({ ...specs[name], component: adapters[name] as ComponentRenderer<any> });

/** Our views as an OpenUI library: the specs of packages/screen, so the same programs parse here and in lint. */
export const library = createLibrary({ components: (Object.keys(adapters) as ViewName[]).map(define), root: ROOT });
