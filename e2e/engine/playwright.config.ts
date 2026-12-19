// The engine specs on their own: the root config with only the web dev server, on 127.0.0.1:5291.
// `npx playwright test -c e2e/engine/playwright.config.ts --grep-invert @hero` is the CI-safe set.
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import base from '../../playwright.config.ts';

export default defineConfig({
  ...base,
  testDir: '.',
  use: { ...base.use, baseURL: 'http://127.0.0.1:5291' },
  webServer: {
    command: 'npx vite --config e2e/engine/vite.config.ts --host 127.0.0.1 --port 5291 --strictPort',
    cwd: join(import.meta.dirname, '../..'),
    url: 'http://127.0.0.1:5291/',
    reuseExistingServer: false,
  },
});
