// GroupCard: one behaviour change — its label, how many inputs, the smallest input, the view, the PR's own words, the taps.
import type { Encoded } from "@unsaid/codec";
import type { ChangeKind } from "@unsaid/core";
import type { GroupToolResult } from "@unsaid/screen";
import { Check, CornerDownLeft, Flag } from "lucide-react";
import type { ReactNode } from "react";
import { ForkGlyph } from "../styles/tracks.tsx";
import { callText, formatCount } from "./value.tsx";

const KINDS: Record<ChangeKind, string> = {
  "now-throws": "Now throws",
  "no-longer-throws": "No longer throws",
  "error-changed": "Throws a different error",
  "type-changed": "Returns a different type",
  "length-changed": "Returns a different length",
  "order-changed": "Same items, new order",
  "number-changed": "A number changed",
  "text-changed": "Text changed",
  "value-changed": "Value changed",
  "timeout-changed": "Time limit reached on one side",
};

export const kindText = (kind: ChangeKind): string => KINDS[kind];

/** Where in the answer the change sits, in words: `$[].total` → "total of an item", `$[]` → "an item". */
const pathWords = (path: string): string =>
  (path.match(/\[\]|\.[^.[]+/g) ?? [])
    .map((step) => (step === "[]" ? "an item" : step.slice(1)))
    .reverse()
    .join(" of ");

type GroupLabel = NonNullable<GroupToolResult["label"]>;

/** What the card shows as its state: the label step's answer, unless the user marked the change intended. */
export type Verdict = "described" | "unsaid" | "intended" | "not-checked";

export const verdictOf = (label: GroupLabel | undefined, intended: boolean): Verdict =>
  intended ? "intended" : (label?.label ?? "not-checked");

const BADGE: Record<Verdict, string> = {
  described: "Described",
  unsaid: "Unsaid",
  intended: "Intended",
  "not-checked": "Not checked",
};

const sourceText = (label: GroupLabel): string =>
  label.source === "title"
    ? "title"
    : label.source === "commit"
      ? `commit ${label.commitSha?.slice(0, 7) ?? ""}`.trim()
      : "description";

function Words({ label, verdict }: { label?: GroupLabel; verdict: Verdict }) {
  if (verdict === "intended") return <p className="group-words dim">You marked this change as intended.</p>;
  if (!label) return <p className="group-words dim">Not checked against the pull request text.</p>;
  if (!label.quote)
    return <p className="group-words dim">Not mentioned in the title, the description or the commits.</p>;
  return (
    <figure className={`group-quote quote-${label.label}`}>
      <figcaption className="dim">
        {label.label === "described" ? "Described in the " : "Not mentioned. The "}
        {sourceText(label)}
        {label.label === "described" ? ":" : " says:"}
      </figcaption>
      <blockquote>{label.quote}</blockquote>
    </figure>
  );
}

/** Props of the `GroupCard` spec (`group`, `title`, `view`, `intend`, `flag`), plus what the direct render adds. */
export interface GroupCardProps {
  /** What the `group` query returns: the group, its label (absent: not checked) and the user's "intended". */
  group: GroupToolResult;
  /** One line about the change, written by the model; the kind of change when absent. */
  title?: string;
  /** The view that makes this change obvious. */
  view: ReactNode;
  intend?: () => void;
  flag?: () => void;
  /** Loads the smallest input into the console. */
  load?: (args: Encoded[]) => void;
  /** Inputs run for the whole function, for "37 of 1,200 inputs"; without it the card says "37 inputs". */
  inputsRun?: number;
  /** More under the view, such as every example. */
  children?: ReactNode;
}

export function GroupCard({ group, title, view, intend, flag, load, inputsRun, children }: GroupCardProps) {
  const { label, intended } = group;
  const verdict = verdictOf(label, intended);
  const titleId = `group-${group.id}`;
  return (
    <article className={`group-card group-${verdict} rise`} aria-labelledby={titleId}>
      <header className="group-head">
        <ForkGlyph />
        <span className={`badge badge-${verdict}`}>{BADGE[verdict]}</span>
        <h3 id={titleId} className="group-title">
          {title ?? kindText(group.kind)}
          {!title && group.path !== "$" && (
            <>
              {" "}
              <span className="faint">in</span> {pathWords(group.path)}
            </>
          )}
        </h3>
        <p className="group-count">
          <span className="num">{formatCount(group.count)}</span>
          {inputsRun !== undefined && (
            <>
              {" "}
              of <span className="num">{formatCount(inputsRun)}</span>
            </>
          )}{" "}
          inputs
        </p>
      </header>
      <div className="group-input">
        <span className="eyebrow">Smallest input</span>
        <code>{callText(group.minimal.args)}</code>
      </div>
      {group.holds.length > 0 && (
        <div className="group-holds">
          <span className="faint">Every one of them has</span>
          <ul>
            {group.holds.map((hold) => (
              <li key={hold} className="chip">
                {hold}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="group-view">
        {view}
        {children}
      </div>
      <Words label={label} verdict={verdict} />
      {(load || intend || flag) && (
        <div className="group-actions">
          {load && (
            <button type="button" className="btn btn-quiet" onClick={() => load(group.minimal.args)}>
              <CornerDownLeft size={16} aria-hidden="true" />
              Load this input
            </button>
          )}
          {intend && (
            <button type="button" className="btn" aria-pressed={intended} onClick={intend}>
              <Check size={16} aria-hidden="true" />
              This is intended
            </button>
          )}
          {flag && (
            <button type="button" className="btn" onClick={flag}>
              <Flag size={16} aria-hidden="true" />
              Flag
            </button>
          )}
        </div>
      )}
    </article>
  );
}
