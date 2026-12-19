# web

**Purpose.** The browser app (Vite + React). For now one placeholder screen that proves the path web → `/api` → server.

**Entry.** `web/index.html` loads `web/src/main.tsx`, which fetches `GET /api/health` and shows the answer.

**Run.** `npm run dev -w web` on port 5273; Vite proxies `/api` to the server dev runner on `http://localhost:8887`, so start `npm run dev -w server` too. `npm run build` writes `web/dist`, which `scripts/scan-bundle.mjs` then checks (AC-21). `npm run test:e2e` runs the Playwright specs of `e2e/` against both dev servers; it uses the Chromium at `PW_CHROMIUM` or the newest one in the Playwright cache and never downloads a browser.

**Rules.** No `VITE_*` variable is named like a secret, and none holds one. Every request of ours goes to the same origin under `/api`. The web imports the rest of the repo only as `@unsaid/*` packages. Module arrows inside `web/src` are in the architecture map and checked by `npm run lint:deps`.
