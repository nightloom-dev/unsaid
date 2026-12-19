// The route is the query string (`?pr=owner/repo/123&fn=name`), read and written with the History API.
import { createContext, useContext } from "react";
import type { MouseEvent, ReactNode } from "react";
import type { Route } from "./link.ts";

/** The address of a route on the current page (`/` or `/preview.html`). A recorder's `?record` stays on. */
export function hrefOf(route: Route): string {
  const record = new URLSearchParams(location.search).has("record");
  if (!route.pr) return `${location.pathname}${record ? "?record" : ""}`;
  const { owner, repo, number } = route.pr;
  const fn = route.fn ? `&fn=${encodeURIComponent(route.fn)}` : "";
  return `${location.pathname}?pr=${owner}/${repo}/${number}${fn}${record ? "&record" : ""}`;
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
