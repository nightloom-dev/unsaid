// The judge's path by keyboard only, the link field, the "intended" tap, and reduced motion.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/** Presses Tab (or Shift+Tab) until the focused element matches `selector` (and has `text`); fails after 60 presses. */
async function tabTo(page: Page, selector: string, { back = false, text = "" } = {}) {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press(back ? "Shift+Tab" : "Tab");
    const hit = await page.evaluate(
      ([s, t]) => (document.activeElement?.matches(s) ?? false) && (!t || document.activeElement?.textContent?.trim() === t),
      [selector, text],
    );
    if (hit) return;
  }
  throw new Error(`no ${selector} ${text} within 60 presses`);
}

test("keyboard: landing → example → function → console → flag", async ({ page }) => {
  await page.goto("/preview.html");
  await tabTo(page, ".tile-link");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\?pr=northwind-labs\/storm-desk\/412$/);
  await expect(page.locator("#verdict-line")).toContainText("2 unsaid");

  await tabTo(page, ".fn-item");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/fn=splitCsvLine/);

  await tabTo(page, ".console input");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type('a,"b,c');
  const out = page.locator(".console-out");
  await expect(out).toContainText('["a", "b,c"]');
  await expect(out).toContainText('["a,b", "c"]');
  await expect(out).toContainText("The versions differ on this input.");

  await tabTo(page, "button", { back: true, text: "Flag" });
  await page.keyboard.press("Enter");
  const sheet = page.locator(".sheet[open]");
  await expect(sheet).toContainText("Review comment");
  await expect(sheet).toContainText('expect(splitCsvLine("\\",")).toStrictEqual([","]);');
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(page.locator(":focus")).toHaveText("Flag");
});

test("the link field takes a pull request link and refuses anything else", async ({ page }) => {
  await page.goto("/preview.html");
  const field = page.getByLabel("Pull request link");
  await field.fill("not a link");
  await field.press("Enter");
  await expect(page.locator("#pr-link-error")).toHaveText("This is not a pull request link");
  await field.fill("https://github.com/harbor-crm/portal/pull/203/files");
  await field.press("Enter");
  await expect(page).toHaveURL(/\?pr=harbor-crm\/portal\/203$/);
  await expect(page.locator(".cal").first()).toBeVisible();
});

test("marking a change intended moves it out of unsaid, and back", async ({ page }) => {
  await page.goto("/preview.html?pr=harbor-crm/portal/203");
  const verdict = page.locator(".verdict");
  await expect(verdict).toContainText("1 unsaid");
  const tap = page.getByRole("button", { name: "This is intended" });
  await tap.click();
  await expect(verdict).toContainText("0 unsaid");
  await expect(verdict).toContainText("1 intended");
  await expect(tap).toHaveAttribute("aria-pressed", "true");
  await tap.click();
  await expect(verdict).toContainText("1 unsaid");
});

test.describe("reduced motion", () => {
  /** Animations still playing, as "name on element" lines. */
  const running = (page: Page) =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running")
        .map((a) => `${a instanceof CSSAnimation ? a.animationName : "transition"} on ${String((a.effect as KeyframeEffect | null)?.target?.className)}`),
    );

  test("the page moves without the setting", async ({ page }) => {
    await page.goto("/preview.html");
    await expect(page.locator(".tiles")).toBeVisible();
    expect((await running(page)).length).toBeGreaterThan(0);
  });

  test("nothing moves with it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/preview.html?pr=preview/running/6");
    await expect(page.locator(".stage-now")).toHaveText("Running both versions side by side");
    expect(await running(page)).toEqual([]);
    await page.goto("/preview.html");
    await expect(page.locator(".tiles")).toBeVisible();
    expect(await running(page)).toEqual([]);
  });
});
