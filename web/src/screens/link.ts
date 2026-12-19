// Reading routes and pasted links: plain text in, a pull request out. No DOM, so it runs in unit tests too.
import type { PrRef } from "@unsaid/core";

export interface Route {
  pr: PrRef | null;
  fn: string | null;
}

const NAME = /^[\w.-]+$/;

const refFrom = (owner = "", repo = "", number = ""): PrRef | null =>
  NAME.test(owner) && NAME.test(repo) && /^\d+$/.test(number) && Number(number) > 0
    ? { owner, repo, number: Number(number) }
    : null;

export function readRoute(search: string): Route {
  const params = new URLSearchParams(search);
  const [owner, repo, number, ...rest] = (params.get("pr") ?? "").split("/");
  return { pr: rest.length === 0 ? refFrom(owner, repo, number) : null, fn: params.get("fn") || null };
}

/**
 * A pull request link as pasted: `https://github.com/o/r/pull/12`, also with `/files` or another tab, a query or a hash.
 * The pipeline's `parsePrUrl` (web/src/github) replaces this once screens can reach it.
 */
export function parseLink(text: string): PrRef | null {
  const match = /^\s*(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+)\/pull\/(\d+)(?:\/[\w-]*)?\/?(?:[?#]\S*)?\s*$/i.exec(text);
  return match ? refFrom(match[1], match[2], match[3]) : null;
}
