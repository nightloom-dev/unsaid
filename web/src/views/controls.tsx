// Console controls, one per parameter, each named by the parameter it edits. They live inside a Console.
import { isTagged, show } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import type { Param, TypeShape } from "@unsaid/core";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { useField } from "./console.tsx";

function Field({ param, id, error, children }: { param: Param; id: string; error: string | null; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>
        <code>{param.name}</code>
        {param.typeText && <span className="faint"> {param.typeText}</span>}
      </label>
      {children}
      <p className="field-error" id={`${id}-error`} aria-live="polite">
        {error}
      </p>
    </div>
  );
}

/** What a field's text reads as: a value, or why it cannot be read. */
type Read = { value: Encoded } | { error: string };

/** A text field whose text is parsed into a value; text that does not parse shows why and holds the console. */
function Parsed({ name, toText, parse, multiline, extra }: {
  name: string;
  toText: (value: Encoded) => string;
  parse: (text: string) => Read;
  multiline?: boolean;
  extra?: (text: string, put: (text: string) => void) => ReactNode;
}) {
  const { param, value, set, id } = useField(name);
  const [text, setText] = useState(() => toText(value));
  const [error, setError] = useState<string | null>(null);
  const put = (next: string) => {
    setText(next);
    const read = parse(next);
    setError("error" in read ? read.error : null);
    set("error" in read ? undefined : read.value);
  };
  const props = {
    id,
    value: text,
    "aria-invalid": error !== null,
    "aria-describedby": `${id}-error`,
    spellCheck: false,
    autoComplete: "off",
  };
  return (
    <Field param={param} id={id} error={error}>
      <div className="field-row">
        {multiline ? (
          <textarea {...props} rows={3} onChange={(e) => put(e.target.value)} />
        ) : (
          <input {...props} type="text" onChange={(e) => put(e.target.value)} />
        )}
        {extra?.(text, put)}
      </div>
    </Field>
  );
}


const asText = (v: Encoded) => (typeof v === "string" ? v : "");

export function TextInput({ param }: { param: string }) {
  return <Parsed name={param} toText={asText} parse={(value) => ({ value })} />;
}

const SPECIAL: Record<string, Encoded> = { NaN: { $: "nan" }, Infinity: { $: "inf" }, "-Infinity": { $: "-inf" }, "-0": { $: "-0" } };

function readNumber(text: string): Read {
  const t = text.trim();
  const special = SPECIAL[t];
  if (special) return { value: special };
  const n = Number(t);
  return t !== "" && Number.isFinite(n) ? { value: n } : { error: "Not a number" };
}

const decimals = (text: string) => Math.min(4, text.trim().split(".")[1]?.length ?? 0);

export function NumberInput({ param }: { param: string }) {
  const step = (text: string, put: (t: string) => void, sign: 1 | -1) => {
    const n = Number(text.trim());
    if (!Number.isFinite(n)) return;
    const d = decimals(text);
    put((n + sign * 10 ** -d).toFixed(d));
  };
  return (
    <Parsed
      name={param}
      toText={(v) => (typeof v === "number" ? String(v) : show(v))}
      parse={readNumber}
      extra={(text, put) => (
        <span className="stepper">
          <button type="button" className="btn" aria-label={`Decrease ${param}`} onClick={() => step(text, put, -1)}>
            <Minus size={16} aria-hidden="true" />
          </button>
          <button type="button" className="btn" aria-label={`Increase ${param}`} onClick={() => step(text, put, 1)}>
            <Plus size={16} aria-hidden="true" />
          </button>
        </span>
      )}
    />
  );
}

export function DateInput({ param }: { param: string }) {
  const { param: p, value, set, id } = useField(param);
  const iso = isTagged(value) && value.$ === "date" ? value.iso : null;
  return (
    <Field param={p} id={id} error={null}>
      <input
        id={id}
        type="date"
        value={iso ? iso.slice(0, 10) : ""}
        aria-describedby={`${id}-error`}
        onChange={(e) => set({ $: "date", iso: e.target.value ? `${e.target.value}T00:00:00.000Z` : null })}
      />
      <span className="faint field-hint">Empty is an Invalid Date. The day starts at midnight UTC.</span>
    </Field>
  );
}

export function Toggle({ param }: { param: string }) {
  const { param: p, value, set, id } = useField(param);
  return (
    <div className="field field-toggle">
      <input id={id} type="checkbox" role="switch" checked={value === true} onChange={(e) => set(e.target.checked)} />
      <label htmlFor={id}>
        <code>{p.name}</code> <span className="faint">{value === true ? "true" : "false"}</span>
      </label>
    </div>
  );
}

/** Fixed choices a shape allows: enum members, literals, booleans, null and undefined. */
function choicesOf(shape: TypeShape): Encoded[] {
  switch (shape.kind) {
    case "enum":
      return shape.values;
    case "literal":
      return [shape.value];
    case "boolean":
      return [true, false];
    case "null":
      return [null];
    case "undefined":
      return [{ $: "undefined" }];
    case "union":
      return shape.options.flatMap(choicesOf);
    default:
      return [];
  }
}

export function Select({ param }: { param: string }) {
  const { param: p, value, set, id } = useField(param);
  const choices = choicesOf(p.shape);
  const current = choices.findIndex((c) => show(c) === show(value));
  return (
    <Field param={p} id={id} error={null}>
      <select id={id} value={current} onChange={(e) => set(choices[Number(e.target.value)] ?? null)}>
        {current < 0 && <option value={-1}>{show(value)}</option>}
        {choices.map((c, i) => (
          <option key={show(c)} value={i}>
            {show(c)}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** The element shape of a list-like parameter and how the value is wrapped. */
function listShape(shape: TypeShape): { element: TypeShape; wrap: (items: Encoded[]) => Encoded } {
  if (shape.kind === "bytes")
    return { element: { kind: "number" }, wrap: (values) => ({ $: "bytes", type: shape.type, values }) };
  if (shape.kind === "set") return { element: shape.element, wrap: (values) => ({ $: "set", values }) };
  return { element: shape.kind === "array" ? shape.element : { kind: "unknown" }, wrap: (items) => items };
}

const listItems = (v: Encoded): Encoded[] =>
  Array.isArray(v) ? v : isTagged(v) && (v.$ === "bytes" || v.$ === "set") ? v.values : [];

/** Numbers: comma separated on one line. Strings: one per line, as typed. Anything else: one JSON value per line. */
export function ListInput({ param }: { param: string }) {
  const { param: p } = useField(param);
  const { element, wrap } = listShape(p.shape);
  const numeric = element.kind === "number";
  const strings = element.kind === "string";
  const toText = (v: Encoded) =>
    listItems(v)
      .map((item) => (strings && typeof item === "string" ? item : numeric && typeof item === "number" ? String(item) : JSON.stringify(item)))
      .join(numeric ? ", " : "\n");
  const parse = (text: string): Read => {
    const parts = numeric ? text.split(/[\s,]+/).filter(Boolean) : text.split("\n").filter((line) => line !== "");
    const items: Encoded[] = [];
    for (const [i, part] of parts.entries()) {
      if (strings) items.push(part);
      else if (numeric) {
        const n = readNumber(part);
        if ("error" in n) return { error: `Item ${i + 1} is not a number` };
        items.push(n.value);
      } else {
        try {
          items.push(JSON.parse(part));
        } catch {
          return { error: `Line ${i + 1} is not JSON` };
        }
      }
    }
    return { value: wrap(items) };
  };
  return <Parsed name={param} toText={toText} parse={parse} multiline={!numeric} />;
}

/** Any value as JSON. Tagged forms of the codec are accepted as written, for example {"$":"nan"}. */
export function JsonInput({ param }: { param: string }) {
  const parse = (text: string): Read => {
    try {
      const value: Encoded = JSON.parse(text);
      return { value };
    } catch (cause) {
      return { error: `Not JSON: ${cause instanceof Error ? cause.message : String(cause)}` };
    }
  };
  return <Parsed name={param} toText={(v) => JSON.stringify(v)} parse={parse} multiline />;
}
