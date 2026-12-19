import { globSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Browsers are never downloaded from here. Chromium is PW_CHROMIUM or, without it, the newest
// build an earlier Playwright left in its cache. With neither, Playwright looks for its own
// build and stops if that is not installed.
const cache = join(homedir(), ".cache/ms-playwright");
const revision = (path: string) => Number(/chromium-(\d+)/.exec(path)?.[1]);
const newestCached = globSync("chromium-*/chrome-linux*/chrome", { cwd: cache }).sort(
  (a, b) => revision(b) - revision(a),
)[0];
const executablePath = process.env.PW_CHROMIUM || (newestCached && join(cache, newestCached));

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:5273" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } } }],
  webServer: [
    { command: "npm run dev -w server", url: "http://127.0.0.1:8887/api/health", reuseExistingServer: false },
    { command: "npm run dev -w web", url: "http://localhost:5273", reuseExistingServer: false },
  ],
});
