// Primitives every view uses: one value printed with codec `show`, one outcome, the main/PR pair layout, a note.
import { isTagged, show } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import type { Outcome } from "@unsaid/core";
import type { ReactNode } from "react";

const MARKED = new Set(["undefined", "nan", "inf", "-inf", "-0"]);

/** `undefined`, `null`, `NaN`, `-0`, the infinities and Invalid Date get their own mark. */
const isMark = (e: Encoded): boolean =>
  e === null || (isTagged(e) && (MARKED.has(e.$) || (e.$ === "date" && e.iso === null)));

const kindOf = (e: Encoded): string =>
  isMark(e) ? "mark" : typeof e === "string" ? "str" : typeof e === "number" ? "num" : "obj";

export function Value({ value }: { value: Encoded }) {
  return <code className={`value value-${kindOf(value)}`}>{show(value)}</code>;
}

const counts = new Intl.NumberFormat("en-US");

/** A count from a run, with thousands separators: `1,200`. */
export const formatCount = (n: number): string => counts.format(n);

/** The arguments of one call as text: `"a,\"b,c"` or `[131, 131], 0.25`. */
export const callText = (args: Encoded[]): string => args.map(show).join(", ");

export function OutcomeView({ outcome }: { outcome: Outcome }) {
  switch (outcome.kind) {
    case "return":
      return <Value value={outcome.value} />;
    case "throw":
      return (
        <span className="outcome-other">
          <span className="outcome-kind">throws</span>
          <code className="value value-obj">{outcome.message ? `${outcome.name}: ${outcome.message}` : outcome.name}</code>
        </span>
      );
    case "timeout":
      return <span className="outcome-kind">time limit reached</span>;
    case "blocked":
      return (
        <span className="outcome-other">
          <span className="outcome-kind">blocked</span>
          <code className="value value-obj">{outcome.reason.detail || outcome.reason.code}</code>
        </span>
      );
  }
}

/** "main" or "PR", with its track colour. Main is always left (or above on a narrow screen). */
export function SideLabel({ side }: { side: "old" | "new" }) {
  return <span className={`side-label side-${side}`}>{side === "old" ? "main" : "PR"}</span>;
}

/** Main and PR side by side; the PR side carries the change mark when the two differ. */
export function Sides({ old, next, changed }: { old: ReactNode; next: ReactNode; changed: boolean }) {
  return (
    <div className="sides">
      <div className="side">
        <SideLabel side="old" />
        <div className="side-body">{old}</div>
      </div>
      <div className={changed ? "side side-changed" : "side"}>
        <SideLabel side="new" />
        <div className="side-body">{next}</div>
      </div>
    </div>
  );
}

export function Note({ text }: { text: string }) {
  return <p className="note">{text}</p>;
}
