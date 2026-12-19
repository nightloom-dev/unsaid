// One function's screen: its OpenUI Lang program, rendered by react-lang's Renderer with our library, the pipeline's
// tools as the toolProvider. A program that fails lint or the Renderer's own parse gives way to `defaultScreen`, shown
// through the same Renderer. Before a program exists (the run, or a function that cannot run) the view shows the
// function's state directly.
import { Renderer } from "@openuidev/react-lang";
import type { OpenUIError } from "@openuidev/react-lang";
import type { Encoded } from "@unsaid/codec";
import type { PrSnapshot } from "@unsaid/core";
import { defaultScreen, lint } from "@unsaid/screen";
import { useEffect, useMemo, useRef, useState } from "react";
import { functionBrief } from "../pipeline/index.ts";
import type { FunctionState, Tools } from "../pipeline/index.ts";
import { FunctionScreen, library, ScreenContext } from "../views/index.ts";
import type { ScreenData } from "../views/index.ts";
import { FlagSheet } from "./flag-sheet.tsx";

interface Program {
  text: string;
  streaming: boolean;
  source: "model" | "default";
}

/** The model's program while it passes lint (the streaming lint while it streams), else the default for every group. */
function programOf(fn: FunctionState, refused: boolean): Program {
  const groups = fn.report?.groups ?? [];
  const screen = fn.screen;
  if (screen?.source === "model" && !refused) {
    const known = { functionId: fn.pair.id, groupIds: groups.map((g) => g.id), params: fn.pair.params.map((p) => p.name) };
    if (lint(screen.text, known, { partial: screen.streaming }).ok) return { ...screen, source: "model" };
  }
  return { text: defaultScreen(functionBrief(fn.pair), groups), streaming: false, source: "default" };
}

/** The probe tool's failure as an answer, so the console can say it and the Renderer hides nothing. */
function withProbeFailures(tools: Tools): Tools {
  const probe = tools["probe"];
  if (!probe) return tools;
  const failed = (cause: unknown) => ({ failed: cause instanceof Error ? cause.message : String(cause) });
  return { ...tools, probe: (args) => probe(args).catch(failed) };
}

interface FunctionViewProps {
  fn: FunctionState;
  snapshot?: PrSnapshot;
  tools: Tools;
  /** The group whose flag sheet the `flag` tool opened (`AnalysisState.flagged`). */
  flagged: string | null;
  dismissFlag: () => void;
}

export function FunctionView({ fn, snapshot, tools, flagged, dismissFlag }: FunctionViewProps) {
  const { pair, report } = fn;
  const groups = report?.groups ?? [];
  const [load, setLoad] = useState<ScreenData["load"]>({ args: undefined, n: 0 });
  const [refused, setRefused] = useState(false);
  const [hasRoot, setHasRoot] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const provider = useMemo(() => withProbeFailures(tools), [tools]);
  const program = useMemo(() => programOf(fn, refused), [fn, refused]);

  // "Load this input": the console takes the arguments; bring it into view with its first field focused.
  useEffect(() => {
    if (load.n === 0) return;
    const target = box.current?.querySelector(".console-box");
    target?.scrollIntoView({ block: "start" });
    target?.querySelector<HTMLElement>("input, textarea, select")?.focus({ preventScroll: true });
  }, [load.n]);

  // A model program the Renderer cannot parse or render gives way to the default screen. Query failures are no reason.
  const onError = (errors: OpenUIError[]) => {
    if (program.source === "model" && errors.some((e) => e.severity !== "warning" && (e.source === "parser" || e.source === "runtime"))) {
      setRefused(true);
    }
  };

  const open = groups.find((g) => g.id === flagged);
  const ran = report?.status === "ran" && fn.screen !== null;
  const shell = <FunctionScreen pair={pair} report={report} progress={fn.progress} resolved={fn.resolved} />;
  // The console starts from the first group's smallest input, until the user loads another.
  const start = load.n === 0 ? { args: groups[0]?.minimal.args, n: 0 } : load;
  const screen: ScreenData | null = ran
    ? { pair, report, progress: fn.progress, resolved: fn.resolved, load: start, setLoad: (args: Encoded[]) => setLoad((prev) => ({ args, n: prev.n + 1 })) }
    : null;
  return (
    <>
      {!screen ? (
        shell
      ) : (
        <div ref={box} className="fn-program" data-source={program.source}>
          {/* Until the program's root statement arrives, the function's own state holds its place. */}
          {!hasRoot && shell}
          <ScreenContext value={screen}>
            <Renderer.Root
              key={program.source}
              response={program.text}
              library={library}
              isStreaming={program.streaming}
              toolProvider={provider}
              onError={onError}
              onParseResult={(result) => setHasRoot(result?.root != null)}
            >
              {/* Content keeps every view mounted and fully visible while a console query runs. */}
              <Renderer.Content style={{ opacity: 1 }} />
            </Renderer.Root>
          </ScreenContext>
        </div>
      )}
      {open && report && (
        <FlagSheet
          input={{ prUrl: snapshot?.url ?? "", pair, group: open, inputsRun: report.inputsRun, label: fn.labels.find((l) => l.groupId === open.id) }}
          onClose={dismissFlag}
        />
      )}
    </>
  );
}
