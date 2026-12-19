// Every screen and state of the preview (web/preview.html on fixture data), and the checks each one gets.
import type { Page } from "@playwright/test";

export const WIDTHS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

const pr = (path: string, fn?: string) => `/preview.html?pr=${path}${fn ? `&fn=${fn}` : ""}`;

/** name, address, and the element that shows the screen has settled. */
export const PAGES: { name: string; path: string; ready: string; open?: (page: Page) => Promise<void> }[] = [
  { name: "landing", path: "/preview.html", ready: ".tiles" },
  { name: "csv-cells", path: pr("northwind-labs/storm-desk/412"), ready: ".console-out .sides" },
  { name: "brightness", path: pr("pixelkit/imagery/88"), ready: ".console-out .sides" },
  { name: "currency-text", path: pr("ledgerline/billing/1290"), ready: ".console-out .sides" },
  { name: "currency-tree", path: pr("ledgerline/billing/1290", "planSummary"), ready: ".tree-view" },
  { name: "group-lists", path: pr("tablekit/aggregate/57"), ready: ".tl-line" },
  { name: "date-calendar", path: pr("harbor-crm/portal/203"), ready: ".cal" },
  {
    name: "flag-sheet",
    path: pr("northwind-labs/storm-desk/412"),
    ready: ".sheet[open]",
    open: (page) => page.getByRole("button", { name: "Flag" }).first().click(),
  },
  {
    name: "examples-table",
    path: pr("northwind-labs/storm-desk/412"),
    ready: ".more[open] .ba-table",
    open: (page) => page.locator(".more summary").first().click(),
  },
  { name: "nothing-changed", path: pr("preview/nothing/1"), ready: ".state-same" },
  { name: "mixed-ran", path: pr("preview/mixed/2"), ready: ".group-card" },
  { name: "cannot-run", path: pr("preview/mixed/2", "readConfig"), ready: ".state-card" },
  { name: "not-analysed", path: pr("preview/mixed/2", "mergeEnv"), ready: ".state-card" },
  { name: "running", path: pr("preview/running/6"), ready: ".stage-now >> text=Running both versions" },
  { name: "failed", path: pr("preview/failed/3"), ready: "#state-title" },
  { name: "allowance-spent", path: pr("preview/allowance/4"), ready: "#state-title" },
  { name: "github-limit", path: pr("preview/github-limit/5"), ready: "#state-title" },
  { name: "no-functions", path: pr("preview/empty/7"), ready: "#state-title" },
];

/** Elements that reach past the viewport, or whose own box cuts off content, outside a box made to scroll. */
export function clipped(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const name = (el: Element) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} "${(el.textContent ?? "").slice(0, 40)}"`;
    const found: string[] = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest(".sr-only, .skip")) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      if (box.right > width + 1 || box.left < -1) found.push(`outside: ${name(el)}`);
      const style = getComputedStyle(el);
      if (["hidden", "clip"].includes(style.overflowX) && el.scrollWidth > el.clientWidth + 1) found.push(`cut: ${name(el)}`);
    }
    return found;
  });
}
