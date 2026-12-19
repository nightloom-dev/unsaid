// What the server is told about a pull request, cut to the caps of packages/api so a request is never refused as too large.
import { LIMITS } from '@unsaid/api';
import type { FunctionBrief, GroupBrief, PrText } from '@unsaid/api';
import type { FunctionPair, Group, PrSnapshot } from '@unsaid/core';

/** At most `LIMITS.linesPerSide` lines and `LIMITS.charsPerSide` characters, cut at the end. */
function clipSource(text: string): string {
  return text.split('\n').slice(0, LIMITS.linesPerSide).join('\n').slice(0, LIMITS.charsPerSide);
}

export function functionBrief(pair: FunctionPair): FunctionBrief {
  return {
    id: pair.id,
    name: pair.name.slice(0, 200),
    path: (pair.new ?? pair.old)?.path ?? pair.id.split('#')[0] ?? pair.id,
    params: pair.params.slice(0, LIMITS.params).map((p) => ({
      name: p.name,
      typeText: p.typeText.slice(0, 200),
      optional: p.optional,
      kind: p.shape.kind,
    })),
    oldText: clipSource(pair.oldText),
    newText: clipSource(pair.newText),
  };
}

/**
 * The groups the model may see: the `Group` without its extra examples. A group whose minimal example is over the cap
 * is left out; it keeps its card, without a label, and the default view.
 */
export function groupBriefs(groups: Group[]): GroupBrief[] {
  return groups
    .filter((g) => JSON.stringify(g.minimal).length <= LIMITS.exampleChars && g.path.length <= 200)
    .map(({ id, functionId, kind, path, count, minimal, holds }) => ({
      id,
      functionId,
      kind,
      path,
      count,
      minimal,
      holds: holds.slice(0, LIMITS.holds).map((h) => h.slice(0, 200)),
    }));
}

/** Title, body and commit messages within `LIMITS.prTextChars` together: the title first, then the body, then commits in order. */
export function prText(snapshot: PrSnapshot): PrText {
  let left = LIMITS.prTextChars;
  const take = (text: string) => {
    const kept = text.slice(0, left);
    left -= kept.length;
    return kept;
  };
  const title = take(snapshot.title);
  const body = take(snapshot.body);
  const commits = snapshot.commits.slice(0, LIMITS.commits).map((c) => ({ sha: c.sha, message: take(c.message) }));
  return { title, body, commits };
}

/** The list in pieces of at most `size`. */
export function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
