// The engine specs on their own: the root config with only the web dev server, on 127.0.0.1:5291.
// `npx playwright test -c e2e/engine/playwright.config.ts --grep-invert @hero` is the CI-safe set.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import base from '../../playwright.config.ts';

// Firefox and WebKit run sandbox.spec too, from PW_FIREFOX / PW_WEBKIT (an executable) or from this Playwright's own
// build in the cache. Nothing is downloaded. Older cached builds do not speak this Playwright's protocol: with 1.66.1,
// firefox-1522 and webkit-2287 fail at the first page (it expects 1589 and 2413), so they are not picked up by number.
const root = join(import.meta.dirname, '../..');
const builds = (JSON.parse(readFileSync(join(root, 'node_modules/playwright-core/browsers.json'), 'utf8')) as { browsers: { name: string; revision: string }[] }).browsers;
const own = (name: string) => existsSync(join(homedir(), '.cache/ms-playwright', `${name}-${builds.find((b) => b.name === name)?.revision}`));
const engines = [
  { name: 'firefox', device: devices['Desktop Firefox'], executablePath: process.env.PW_FIREFOX },
  { name: 'webkit', device: devices['Desktop Safari'], executablePath: process.env.PW_WEBKIT },
]
  .filter((e) => e.executablePath || own(e.name))
  .map((e) => ({ name: e.name, testMatch: /sandbox\.spec\.ts/, use: { ...e.device, launchOptions: { executablePath: e.executablePath } } }));

export default defineConfig({
  ...base,
  testDir: '.',
  // One at a time: the network spec's socket server takes 127.0.0.1:5292, and each engine runs that spec.
  workers: 1,
  projects: [...(base.projects ?? []), ...engines],
  use: { ...base.use, baseURL: 'http://127.0.0.1:5291' },
  webServer: {
    command: 'npx vite --config e2e/engine/vite.config.ts --host 127.0.0.1 --port 5291 --strictPort',
    cwd: root,
    url: 'http://127.0.0.1:5291/',
    reuseExistingServer: false,
  },
});
