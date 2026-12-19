// The entry: fonts, styles, and `mount`. index.html marks its root `data-app="live"` and mounts here;
// the preview (web/preview.html → web/fixtures/preview.tsx) calls `mount` with fixture data instead.
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles/tokens.css";
import "./styles/base.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./screens/index.ts";
import type { AppProps } from "./screens/index.ts";
import { start } from "./pipeline/index.ts";

export type { AppProps, GalleryTile, Start } from "./screens/index.ts";
export type { Analysis, AnalysisState, FunctionState, Tools } from "./pipeline/index.ts";

export function mount(root: HTMLElement, props: AppProps) {
  createRoot(root).render(
    <StrictMode>
      <App {...props} />
    </StrictMode>,
  );
}

// No gallery index exists yet, so the live landing shows no example tiles; a pasted link runs live.
const root = document.getElementById("root");
if (root?.dataset["app"] === "live") mount(root, { start: (ref) => start(ref, "live"), gallery: [] });
