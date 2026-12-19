// Console: the visitor types arguments; both versions answer side by side. Calls `probe` from props, which
// runs the same sandbox as the analysis. No model is involved.
import type { Encoded } from "@unsaid/codec";
import type { FunctionPair, Param, ProbeResult, TypeShape } from "@unsaid/core";
import { Equal, Split, Terminal } from "lucide-react";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { OutcomeView, Sides } from "./value.tsx";

/** A starting value for a parameter with no example to load. */
function defaultFor(shape: TypeShape): Encoded {
  switch (shape.kind) {
    case "string":
      return "";
    case "number":
      return 0;
    case "boolean":
      return false;
    case "bigint":
      return { $: "bigint", value: "0" };
    case "date":
      return { $: "date", iso: null };
    case "undefined":
      return { $: "undefined" };
    case "literal":
      return shape.value;
    case "enum":
      return shape.values[0] ?? null;
    case "array":
      return [];
    case "tuple":
      return shape.elements.map(defaultFor);
    case "object":
      return Object.fromEntries(shape.fields.filter((f) => !f.optional).map((f) => [f.name, defaultFor(f.shape)]));
    case "union":
      return shape.options[0] ? defaultFor(shape.options[0]) : null;
    case "bytes":
      return { $: "bytes", type: shape.type, values: [] };
    case "map":
      return { $: "map", entries: [] };
    case "set":
      return { $: "set", values: [] };
    default:
      return null;
  }
}

interface ConsoleState {
  params: Param[];
  values: Encoded[];
  /** `undefined` marks the field as not readable: the console waits instead of probing. */
  set: (index: number, value: Encoded | undefined) => void;
  id: string;
}

const ConsoleContext = createContext<ConsoleState | null>(null);

/** For a control: its parameter, current value and setter, found by parameter name. */
export function useField(name: string) {
  const state = useContext(ConsoleContext);
  const index = state?.params.findIndex((p) => p.name === name) ?? -1;
  const param = state?.params[index];
  if (!state || !param) throw new Error(`A console control names "${name}", which is not a parameter here`);
  return { param, value: state.values[index] ?? null, set: (v: Encoded | undefined) => state.set(index, v), id: `${state.id}-${index}` };
}

export interface ConsoleProps {
  pair: FunctionPair;
  /** Both versions on these arguments; null when there is nothing to run yet (the `probe` query still empty). */
  probe: (args: Encoded[]) => Promise<ProbeResult | null>;
  /** Arguments to start from, such as a group's smallest input. Change `key` to load new ones. */
  initial?: Encoded[];
  /** The controls, one per parameter: TextInput, NumberInput, DateInput, Toggle, Select, ListInput, JsonInput. */
  children: ReactNode;
}

type Answer = { state: "idle" } | { state: "running" } | { state: "done"; result: ProbeResult } | { state: "failed"; message: string };

export function Console({ pair, probe, initial, children }: ConsoleProps) {
  const id = useId();
  const [values, setValues] = useState<Encoded[]>(() => initial ?? pair.params.map((p) => defaultFor(p.shape)));
  const [invalid, setInvalid] = useState<ReadonlySet<number>>(new Set());
  const [answer, setAnswer] = useState<Answer>({ state: "running" });
  const latest = useRef(0);

  const set = (index: number, value: Encoded | undefined) => {
    setInvalid((prev) => {
      const next = new Set(prev);
      if (value === undefined) next.add(index);
      else next.delete(index);
      return next;
    });
    if (value !== undefined) setValues((prev) => prev.map((v, i) => (i === index ? value : v)));
  };

  useEffect(() => {
    if (invalid.size > 0) return;
    const call = ++latest.current;
    const timer = setTimeout(() => {
      setAnswer({ state: "running" });
      probe(values).then(
        (result) => call === latest.current && setAnswer(result ? { state: "done", result } : { state: "idle" }),
        (cause: unknown) =>
          call === latest.current &&
          setAnswer({ state: "failed", message: cause instanceof Error ? cause.message : String(cause) }),
      );
    }, 120);
    return () => clearTimeout(timer);
  }, [values, invalid, probe]);

  const result = answer.state === "done" ? answer.result : null;
  return (
    <section className="console card" aria-labelledby={`${id}-title`}>
      <header className="console-head">
        <Terminal size={18} aria-hidden="true" />
        <h3 id={`${id}-title`}>Try your own input</h3>
        <p className="faint">Both versions run in the sandbox in this tab. No model is involved.</p>
      </header>
      <ConsoleContext value={{ params: pair.params, values, set, id }}>
        <div className="console-controls">{children}</div>
      </ConsoleContext>
      <div className="console-out" aria-live="polite">
        <p className={result && !result.same ? "console-status accent" : "console-status"}>
          {answer.state === "failed" ? (
            `The sandbox did not answer: ${answer.message}`
          ) : invalid.size > 0 ? (
            "Waiting for a value that can be read."
          ) : answer.state === "idle" ? (
            "Set a value to run both versions."
          ) : !result ? (
            "Running both versions…"
          ) : result.same ? (
            <>
              <Equal size={16} aria-hidden="true" /> Both versions give the same answer.
            </>
          ) : (
            <>
              <Split size={16} aria-hidden="true" /> The versions differ on this input.
            </>
          )}
        </p>
        {result && (
          <Sides old={<OutcomeView outcome={result.old} />} next={<OutcomeView outcome={result.new} />} changed={!result.same} />
        )}
      </div>
    </section>
  );
}
