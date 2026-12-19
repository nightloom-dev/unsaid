// GroupCard: one behaviour change — its label, how many inputs, the smallest input, the view, the PR's own words, the taps.
import type { Encoded } from "@unsaid/codec";
import type { ChangeKind, Group } from "@unsaid/core";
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

/** The label of a group as the label step returned it (same fields as `Label` of packages/api). */
export interface GroupLabel {
  label: "described" | "unsaid";
  quote: string | null;
  source: "title" | "body" | "commit" | null;
  commitSha?: string;
}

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

export interface GroupCardProps {
  group: Group;
  label?: GroupLabel;
  intended: boolean;
  /** One line about the change, written by the model; the kind of change when absent. */
  title?: string;
  /** Inputs run for the whole function, for "37 of 1,200 inputs". */
  inputsRun: number;
  /** The view that makes this change obvious. */
  children: ReactNode;
  onLoad?: (args: Encoded[]) => void;
  onIntended?: () => void;
  onFlag?: () => void;
}

export function GroupCard(props: GroupCardProps) {
  const { group, label, intended, title, inputsRun, children, onLoad, onIntended, onFlag } = props;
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
              <span className="faint">at</span> <code>{group.path}</code>
            </>
          )}
        </h3>
        <p className="group-count">
          <span className="num">{formatCount(group.count)}</span> of{" "}
          <span className="num">{formatCount(inputsRun)}</span> inputs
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
      <div className="group-view">{children}</div>
      <Words label={label} verdict={verdict} />
      {(onLoad || onIntended || onFlag) && (
        <div className="group-actions">
          {onLoad && (
            <button type="button" className="btn btn-quiet" onClick={() => onLoad(group.minimal.args)}>
              <CornerDownLeft size={16} aria-hidden="true" />
              Load this input
            </button>
          )}
          {onIntended && (
            <button type="button" className="btn" aria-pressed={intended} onClick={onIntended}>
              <Check size={16} aria-hidden="true" />
              This is intended
            </button>
          )}
          {onFlag && (
            <button type="button" className="btn" onClick={onFlag}>
              <Flag size={16} aria-hidden="true" />
              Flag
            </button>
          )}
        </div>
      )}
    </article>
  );
}
