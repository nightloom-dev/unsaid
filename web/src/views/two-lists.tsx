// TwoLists: for order changes. Main's list on the left, the PR's on the right, a line from each item to
// where it went. Straight lines stayed in place; amber lines moved.
import { canonical, isTagged } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import type { Group, Outcome } from "@unsaid/core";
import { useLayoutEffect, useRef, useState } from "react";
import { OutcomeView, SideLabel, Value } from "./value.tsx";

/** The items of a list-like value: an array, a set, or typed-array elements. `null` for anything else. */
export function itemsOf(outcome: Outcome): Encoded[] | null {
  if (outcome.kind !== "return") return null;
  const v = outcome.value;
  if (Array.isArray(v)) return v;
  if (isTagged(v) && v.$ === "set") return v.values;
  if (isTagged(v) && v.$ === "bytes") return v.values;
  return null;
}

/** For each PR item, the index of the same item in main's list (first unmatched one), or -1. */
function match(old: Encoded[], next: Encoded[]): number[] {
  const used = new Set<number>();
  const keys = old.map(canonical);
  return next.map((item) => {
    const key = canonical(item);
    const i = keys.findIndex((k, j) => k === key && !used.has(j));
    if (i >= 0) used.add(i);
    return i;
  });
}

/** What a list view shows when one side returned something other than a list. */
export function NotAList({ group }: { group: Group }) {
  return (
    <p className="note">
      One side did not return a list: <OutcomeView outcome={group.minimal.old} /> and{" "}
      <OutcomeView outcome={group.minimal.new} />.
    </p>
  );
}

interface Line {
  y1: number;
  y2: number;
  moved: boolean;
}

function List({ items, side, refs }: { items: Encoded[]; side: "old" | "new"; refs: (HTMLLIElement | null)[] }) {
  return (
    <ol className={`tl-list tl-${side}`}>
      {items.map((item, i) => (
        <li
          key={i}
          ref={(el) => {
            refs[i] = el;
          }}
        >
          <span className="tl-pos num">{i + 1}</span>
          <Value value={item} />
        </li>
      ))}
    </ol>
  );
}

export function TwoLists({ group }: { group: Group }) {
  const old = itemsOf(group.minimal.old);
  const next = itemsOf(group.minimal.new);
  const box = useRef<HTMLDivElement>(null);
  const oldRefs = useRef<(HTMLLIElement | null)[]>([]).current;
  const newRefs = useRef<(HTMLLIElement | null)[]>([]).current;
  const [lines, setLines] = useState<Line[]>([]);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !old || !next) return;
    const pairs = match(old, next);
    const measure = () => {
      const top = el.getBoundingClientRect().top;
      const mid = (li: HTMLLIElement | null | undefined) => {
        const r = li?.getBoundingClientRect();
        return r ? r.top - top + r.height / 2 : 0;
      };
      setHeight(el.getBoundingClientRect().height);
      setLines(
        pairs.flatMap((i, j) => (i < 0 ? [] : [{ y1: mid(oldRefs[i]), y2: mid(newRefs[j]), moved: i !== j }])),
      );
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [old, next, oldRefs, newRefs]);

  if (!old || !next) return <NotAList group={group} />;
  const moved = lines.filter((l) => l.moved).length;
  return (
    <div className="tl-view">
      <div className="tl-heads">
        <SideLabel side="old" />
        <span />
        <SideLabel side="new" />
      </div>
      <div className="tl-grid" ref={box}>
        <List items={old} side="old" refs={oldRefs} />
        <svg className="tl-lines" viewBox={`0 0 100 ${height || 1}`} preserveAspectRatio="none" aria-hidden="true">
          {lines.map((l, i) => (
            <path
              key={i}
              pathLength={1}
              className={l.moved ? "tl-line tl-moved" : "tl-line"}
              d={`M0 ${l.y1}C50 ${l.y1} 50 ${l.y2} 100 ${l.y2}`}
            />
          ))}
        </svg>
        <List items={next} side="new" refs={newRefs} />
      </div>
      <p className="faint tl-summary">
        {moved === 0 ? "Every item kept its place." : `${moved} of ${next.length} items changed place.`}
      </p>
    </div>
  );
}
