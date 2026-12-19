// StringDiff: for text. Both answers as printed (quotes and escapes kept), character by character:
// struck through on main where the PR dropped text, underlined on the PR where it added text.
import { show } from "@unsaid/codec";
import type { Group, Outcome } from "@unsaid/core";
import { SideLabel } from "./value.tsx";

interface Piece {
  text: string;
  changed: boolean;
}

/** Above this many characters in the differing middle, the middle is marked whole instead of diffed. */
const MAX_MIDDLE = 400;

const textOf = (o: Outcome): string =>
  o.kind === "return"
    ? show(o.value)
    : o.kind === "throw"
      ? `throws ${o.message ? `${o.name}: ${o.message}` : o.name}`
      : o.kind === "timeout"
        ? "time limit reached"
        : `blocked: ${o.reason.detail || o.reason.code}`;

function push(pieces: Piece[], text: string, changed: boolean) {
  if (!text) return;
  const last = pieces.at(-1);
  if (last && last.changed === changed) last.text += text;
  else pieces.push({ text, changed });
}

/** Longest common subsequence of two short strings: which characters each side keeps. */
function lcs(a: string, b: string): { old: Piece[]; next: Piece[] } {
  const w = b.length + 1;
  const t = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      t[i * w + j] = a[i] === b[j] ? (t[(i + 1) * w + j + 1] ?? 0) + 1 : Math.max(t[(i + 1) * w + j] ?? 0, t[i * w + j + 1] ?? 0);
  const old: Piece[] = [];
  const next: Piece[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push(old, a[i] ?? "", false);
      push(next, b[j] ?? "", false);
      i++;
      j++;
    } else if ((t[(i + 1) * w + j] ?? 0) >= (t[i * w + j + 1] ?? 0)) push(old, a[i++] ?? "", true);
    else push(next, b[j++] ?? "", true);
  }
  push(old, a.slice(i), true);
  push(next, b.slice(j), true);
  return { old, next };
}

export function charDiff(a: string, b: string): { old: Piece[]; next: Piece[] } {
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  const am = a.slice(p, a.length - s);
  const bm = b.slice(p, b.length - s);
  const middle =
    am.length <= MAX_MIDDLE && bm.length <= MAX_MIDDLE
      ? lcs(am, bm)
      : { old: [{ text: am, changed: true }], next: [{ text: bm, changed: true }] };
  const wrap = (mid: Piece[]) => {
    const out: Piece[] = [];
    push(out, a.slice(0, p), false);
    for (const piece of mid) push(out, piece.text, piece.changed);
    push(out, a.slice(a.length - s), false);
    return out;
  };
  return { old: wrap(middle.old), next: wrap(middle.next) };
}

function Line({ pieces, side }: { pieces: Piece[]; side: "old" | "new" }) {
  const Mark = side === "old" ? "del" : "ins";
  return (
    <code className={`sd-line sd-${side}`}>
      {pieces.map((piece, i) => (piece.changed ? <Mark key={i}>{piece.text}</Mark> : <span key={i}>{piece.text}</span>))}
    </code>
  );
}

export function StringDiff({ group }: { group: Group }) {
  const { old, next } = charDiff(textOf(group.minimal.old), textOf(group.minimal.new));
  return (
    <div className="sd-view">
      <div className="sd-row">
        <SideLabel side="old" />
        <Line pieces={old} side="old" />
      </div>
      <div className="sd-row sd-row-new">
        <SideLabel side="new" />
        <Line pieces={next} side="new" />
      </div>
    </div>
  );
}
