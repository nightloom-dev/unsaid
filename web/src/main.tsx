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
import { loadGallery, loadGalleryIndex, start } from "./pipeline/index.ts";
import type { GalleryTile } from "./pipeline/index.ts";

export type { AppProps, Start } from "./screens/index.ts";
export type { Analysis, AnalysisState, FunctionState, GalleryTile, Tools } from "./pipeline/index.ts";

export function mount(root: HTMLElement, props: AppProps) {
  createRoot(root).render(
    <StrictMode>
      <App {...props} />
    </StrictMode>,
  );
}

// The live app: the gallery index first (no file is an empty gallery). A pull request with a tile runs from its
// recorded gallery file, with no /api call; any other runs live.
const root = document.getElementById("root");
if (root?.dataset["app"] === "live") {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  void loadGalleryIndex()
    .catch((error: unknown) => {
      console.error(error);
      return [];
    })
    .then((gallery: GalleryTile[]) =>
      mount(root, {
        gallery,
        start: async (ref) => {
          const tile = gallery.find((t) => same(t.ref.owner, ref.owner) && same(t.ref.repo, ref.repo) && t.ref.number === ref.number);
          return start(ref, tile ? { gallery: await loadGallery(tile.slug) } : "live");
        },
      }),
    );
}
