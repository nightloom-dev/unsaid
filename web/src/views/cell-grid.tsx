// CellGrid: for lists of values (CSV fields, colour channels). One column per position, main above PR;
// a position whose value changed gets a heavy amber frame and a marker.
import { same } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import type { Group } from "@unsaid/core";
import { NotAList, itemsOf } from "./two-lists.tsx";
import { SideLabel, Value } from "./value.tsx";

function Cell({ item, changed, side }: { item: Encoded | undefined; changed: boolean; side: "old" | "new" }) {
  return (
    <span className={`cg-cell cg-${side}${changed ? " cg-changed" : ""}`}>
      <span className="sr-only">{side === "old" ? "main: " : "PR: "}</span>
      {item === undefined ? <span className="cg-none">no item</span> : <Value value={item} />}
      {changed && side === "new" && <span className="sr-only"> (changed)</span>}
    </span>
  );
}

export function CellGrid({ group }: { group: Group }) {
  const old = itemsOf(group.minimal.old);
  const next = itemsOf(group.minimal.new);
  if (!old || !next) return <NotAList group={group} />;
  const width = Math.max(old.length, next.length);
  const changedAt = (i: number) => {
    const a = old[i];
    const b = next[i];
    return a === undefined || b === undefined || !same(a, b);
  };
  const changes = Array.from({ length: width }, (_, i) => i).filter(changedAt).length;
  return (
    <div className="cg-view">
      <div className="cg-grid">
        <div className="cg-col cg-labels" aria-hidden="true">
          <span className="cg-index">#</span>
          <SideLabel side="old" />
          <SideLabel side="new" />
        </div>
        {Array.from({ length: width }, (_, i) => (
          <div key={i} className="cg-col">
            <span className="cg-index num">{i}</span>
            <Cell item={old[i]} changed={changedAt(i)} side="old" />
            <Cell item={next[i]} changed={changedAt(i)} side="new" />
          </div>
        ))}
      </div>
      <p className="faint cg-summary">
        {old.length === next.length
          ? `${changes} of ${width} ${width === 1 ? "position" : "positions"} ${changes === 1 ? "differs" : "differ"}.`
          : `main has ${old.length} ${old.length === 1 ? "item" : "items"}, the PR has ${next.length}.`}
      </p>
    </div>
  );
}
