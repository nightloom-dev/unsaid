// ?record on the preview, whose model screen step is a stub: the download appears only with ?record, and the file
// it saves goes through record-gallery's transform into a valid gallery file.
import { readFileSync } from "node:fs";
import { galleryFileSchema, galleryFromRecording } from "@unsaid/api";
import { expect, test } from "@playwright/test";

const BUTTON = { name: /Download recording/ };

test("no download without ?record", async ({ page }) => {
  await page.goto("/preview.html?pr=northwind-labs/storm-desk/412");
  await expect(page.locator(".console-out .sides").first()).toBeVisible();
  await expect(page.getByRole("button", BUTTON)).toHaveCount(0);
});

test("with ?record, the recording downloads and record-gallery turns it into a gallery file", async ({ page }) => {
  await page.goto("/preview.html?record");
  // ?record stays on when the visitor opens a pull request from the landing.
  await page.getByRole("link", { name: "Speed up CSV line splitting with a single regular expression" }).click();
  await expect(page).toHaveURL(/[?&]record(&|$)/);
  const button = page.getByRole("button", BUTTON);
  await expect(button).toHaveText("Download recording");
  await expect(page.locator(".recorder-note")).toHaveCount(0);

  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  expect(download.suggestedFilename()).toBe("northwind-labs-storm-desk-412.json");
  const recording: unknown = JSON.parse(readFileSync(await download.path(), "utf8"));
  const { file, tile } = galleryFromRecording("northwind-labs-storm-desk-412", recording, { model: "stub", recordedAt: new Date().toISOString() });
  expect(Object.keys(galleryFileSchema.parse(file).steps)).toHaveLength(1);
  expect(tile).toMatchObject({ fn: "splitCsvLine", verdict: { changes: 2, described: 0, unsaid: 2 } });
});

test("with ?record, functions on the default screen are named and the offer is marked", async ({ page }) => {
  await page.goto("/preview.html?pr=preview/mixed/2&record");
  await expect(page.getByRole("button", BUTTON)).toHaveText("Download recording anyway");
  await expect(page.locator(".recorder-note")).toContainText("Default screen, not the model's");
});
