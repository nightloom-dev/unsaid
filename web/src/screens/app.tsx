// The app shell: header, routing between the landing and an analysis, footer.
import type { PrRef } from "@unsaid/core";
import { useEffect, useRef, useState } from "react";
import type { Analysis } from "../pipeline/index.ts";
import { ForkGlyph } from "../styles/tracks.tsx";
import { AnalysisPage } from "./analysis.tsx";
import { Landing } from "./landing.tsx";
import type { GalleryTile } from "./pending-types.ts";
import { readRoute } from "./link.ts";
import type { Route } from "./link.ts";
import { NavContext, RouteLink, hrefOf } from "./route.tsx";

/** The pipeline's `start` with its mode chosen: live, or the gallery file of an example. */
export type Start = (ref: PrRef) => Analysis;

export interface AppProps {
  start: Start;
  gallery: GalleryTile[];
}

const same = (a: Route, b: Route) =>
  a.pr?.owner === b.pr?.owner && a.pr?.repo === b.pr?.repo && a.pr?.number === b.pr?.number;

export function App({ start, gallery }: AppProps) {
  const [route, setRoute] = useState(() => readRoute(location.search));
  const main = useRef<HTMLElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    const back = () => setRoute(readRoute(location.search));
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);

  // After a move to another page (not another function of the same PR), start reading from the top.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    main.current?.focus({ preventScroll: true });
    scrollTo({ top: 0 });
  }, [route.pr]);

  const go = (next: Route) => {
    history.pushState(null, "", hrefOf(next));
    moved.current = !same(route, next);
    setRoute(next);
  };

  return (
    <NavContext value={go}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="top page">
        <RouteLink route={{ pr: null, fn: null }} className="brand">
          <ForkGlyph size={18} />
          <span>Unsaid</span>
        </RouteLink>
        <p className="top-note faint">Old and new code, run side by side in your browser</p>
      </header>
      <main id="main" ref={main} tabIndex={-1}>
        {route.pr ? (
          <AnalysisPage key={`${route.pr.owner}/${route.pr.repo}/${route.pr.number}`} pr={route.pr} fn={route.fn} start={start} />
        ) : (
          <Landing gallery={gallery} />
        )}
      </main>
      <footer className="foot page faint">
        <p>Pull request code runs only in a sandbox in this tab, with no network. Every number on screen comes from a run.</p>
      </footer>
    </NavContext>
  );
}
