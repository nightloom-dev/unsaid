// The entry: fonts, styles, and `mount`. index.html marks its root `data-app="live"` and mounts here;
// the preview (web/preview.html → web/fixtures/preview.tsx) calls `mount` with fixture data instead.
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles/tokens.css";
import "./styles/base.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./screens/index.ts";
import type { AppProps, Start } from "./screens/index.ts";

export type { AnalysedFunction, Analysis, AnalysisState, AppProps, GalleryTile, Label, Start } from "./screens/index.ts";

export function mount(root: HTMLElement, props: AppProps) {
  createRoot(root).render(
    <StrictMode>
      <App {...props} />
    </StrictMode>,
  );
}

// Until web/src/pipeline lands, a live analysis says so instead of pretending. Replace with the pipeline's `start`.
const notConnected: Start = () => ({
  subscribe: (fn) => {
    fn({ stage: "failed", functions: [], error: { code: "not-connected", message: "Live analysis is not connected in this build yet. The examples will come with the gallery." } });
    return () => {};
  },
  tools: {
    probe: () => Promise.reject(new Error("not connected")),
    mark_intended: () => Promise.resolve(),
  },
  cancel: () => {},
});

const root = document.getElementById("root");
if (root?.dataset["app"] === "live") mount(root, { start: notConnected, gallery: [] });
