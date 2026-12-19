// Every screen and state at three widths: renders, no horizontal scroll, nothing clipped, no axe violations.
// One full-page screenshot each into test-results/ui-screens (git-ignored), to look at by eye.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { PAGES, WIDTHS, clipped } from "./pages.ts";

for (const size of WIDTHS) {
  test.describe(`${size.width}px`, () => {
    test.use({ viewport: size });

    for (const screen of PAGES) {
      test(screen.name, async ({ page }) => {
        // axe over a full analysis page takes a while on a busy machine
        test.setTimeout(60_000);
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
        await page.goto(screen.path);
        await screen.open?.(page);
        await expect(page.locator(screen.ready).first()).toBeVisible();
        // Let entrance animations end before measuring.
        await page.waitForTimeout(1200);

        expect(errors).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        expect(await clipped(page)).toEqual([]);
        const axe = await new AxeBuilder({ page }).analyze();
        expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

        await page.screenshot({ path: `test-results/ui-screens/${screen.name}-${size.width}.png`, fullPage: true });
      });
    }
  });
}
