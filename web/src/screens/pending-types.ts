// Types the screens need that no module owns yet. When the owner lands, replace the block with an import from it.
import type { PrRef } from "@unsaid/core";

// ---- a gallery index (owner: packages/api gallery or web/src/pipeline): what a landing tile shows ----
export interface GalleryTile {
  ref: PrRef;
  url: string;
  title: string;
  author: string;
  /** The function the tile leads with. */
  fn: string;
  verdict: { changes: number; described: number; unsaid: number };
}
