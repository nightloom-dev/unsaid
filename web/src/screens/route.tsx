// The route is the query string (`?pr=owner/repo/123&fn=name`), read and written with the History API.
import type { PrRef } from "@unsaid/core";
import { createContext, useContext } from "react";
import type { MouseEvent, ReactNode } from "react";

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

/** The address of a route on the current page (`/` or `/preview.html`). */
export function hrefOf(route: Route): string {
  if (!route.pr) return location.pathname;
  const { owner, repo, number } = route.pr;
  const fn = route.fn ? `&fn=${encodeURIComponent(route.fn)}` : "";
  return `${location.pathname}?pr=${owner}/${repo}/${number}${fn}`;
}

/**
 * A pull request link as pasted: `https://github.com/o/r/pull/12`, also with `/files` or another tab, a query or a hash.
 * The pipeline's `parsePrUrl` (web/src/github) replaces this once screens can reach it.
 */
export function parseLink(text: string): PrRef | null {
  const match = /^\s*(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+)\/pull\/(\d+)(?:\/[\w-]*)?\/?(?:[?#]\S*)?\s*$/i.exec(text);
  return match ? refFrom(match[1], match[2], match[3]) : null;
}

export const NavContext = createContext<(route: Route) => void>(() => {});

/** A real link (open in a new tab works); a plain click moves through the History API without a reload. */
export function RouteLink({ route, className, current, children }: { route: Route; className?: string; current?: boolean; children: ReactNode }) {
  const go = useContext(NavContext);
  const click = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(route);
  };
  return (
    <a href={hrefOf(route)} className={className} aria-current={current ? "page" : undefined} onClick={click}>
      {children}
    </a>
  );
}
