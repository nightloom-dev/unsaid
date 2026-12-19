// Tree: for nested values. Both answers as trees; branches that hold a difference start open and carry
// the mark, branches that agree start closed.
import { isTagged, same, show } from "@unsaid/codec";
import type { Encoded } from "@unsaid/codec";
import type { Group } from "@unsaid/core";
import { OutcomeView, SideLabel, Value } from "./value.tsx";

/** Children of a container value as `[key, value]`; `null` for a leaf. */
function childrenOf(e: Encoded): [string, Encoded][] | null {
  if (Array.isArray(e)) return e.map((item, i) => [`${i}`, item]);
  if (e === null || typeof e !== "object") return null;
  if (!isTagged(e)) return Object.entries(e).map(([k, v]) => [k.startsWith("$$") ? k.slice(1) : k, v]);
  if (e.$ === "instance") return childrenOf(e.props);
  if (e.$ === "map") return e.entries.map(([k, v]) => [show(k), v]);
  if (e.$ === "set" || e.$ === "bytes") return e.values.map((item, i) => [`${i}`, item]);
  return null;
}

const summary = (e: Encoded, size: number): string =>
  Array.isArray(e) ? `[${size} items]` : isTagged(e) && e.$ !== "instance" ? `${e.$} (${size})` : `{${size} keys}`;

const MAX_DEPTH = 8;

function Node({ name, value, other, side, depth }: { name: string; value: Encoded; other: Encoded | undefined; side: "old" | "new"; depth: number }) {
  const changed = other === undefined || !same(value, other);
  const kids = childrenOf(value);
  const mark = changed ? (side === "new" ? " tree-changed" : " tree-was") : "";
  if (!kids || depth >= MAX_DEPTH) {
    return (
      <li className={`tree-leaf${mark}`}>
        <span className="tree-key">{name}</span>
        <Value value={value} />
        {changed && <span className="sr-only"> (differs)</span>}
      </li>
    );
  }
  const otherKids = new Map(other === undefined ? [] : (childrenOf(other) ?? []));
  return (
    <li className={`tree-branch${mark}`}>
      <details open={changed}>
        <summary>
          <span className="tree-key">{name}</span>
          <span className="faint">{summary(value, kids.length)}</span>
          {changed && <span className="sr-only"> (differs inside)</span>}
        </summary>
        <ul>
          {kids.map(([key, child]) => (
            <Node key={key} name={key} value={child} other={otherKids.get(key)} side={side} depth={depth + 1} />
          ))}
        </ul>
      </details>
    </li>
  );
}

export function Tree({ group }: { group: Group }) {
  const { old, new: next } = group.minimal;
  const side = (s: "old" | "new") => {
    const mine = s === "old" ? old : next;
    const theirs = s === "old" ? next : old;
    return (
      <div className="tree-side">
        <SideLabel side={s} />
        {mine.kind === "return" ? (
          <ul className="tree">
            <Node
              name="$"
              value={mine.value}
              other={theirs.kind === "return" ? theirs.value : undefined}
              side={s}
              depth={0}
            />
          </ul>
        ) : (
          <OutcomeView outcome={mine} />
        )}
      </div>
    );
  };
  return (
    <div className="tree-view">
      {side("old")}
      {side("new")}
    </div>
  );
}
