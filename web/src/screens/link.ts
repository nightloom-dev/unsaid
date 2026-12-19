// Reading routes: the query string in, a pull request and a function out. Owner, repo and number pass the GitHub
// module's own checks: `parsePrUrl` (through the pipeline) is the one reader of a pull request reference.
import type { PrRef } from "@unsaid/core";
import { parsePrUrl } from "../pipeline/index.ts";

export interface Route {
  pr: PrRef | null;
  fn: string | null;
}

/** `?pr=owner/repo/n&fn=name`. */
export function readRoute(search: string): Route {
  const params = new URLSearchParams(search);
  const [owner, repo, number, ...rest] = (params.get("pr") ?? "").split("/");
  const exact = rest.length === 0 && /^\d+$/.test(number ?? "");
  return { pr: exact ? parsePrUrl(`github.com/${owner}/${repo}/pull/${number}`) : null, fn: params.get("fn") || null };
}
