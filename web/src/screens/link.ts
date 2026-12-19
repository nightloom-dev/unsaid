// Reading routes: the query string in, a pull request and a function out. No DOM, so it runs in unit tests too.
// A pasted link is read by the pipeline's `parsePrUrl` (the GitHub module's), the only link parser.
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
