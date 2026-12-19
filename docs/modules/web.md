# web

**Purpose.** The browser app (Vite + React 19): the landing page, the analysis page of one pull request (stage progress, verdict line, function list, one screen per function) and the flag sheet. The interface is the product, so every view is built for what it shows, and every number on screen comes from a run.

**Entry.** `web/index.html` (root `data-app="live"`) loads `web/src/main.tsx`, which loads the fonts and the design tokens and mounts `App` with a `Start` and a gallery. `main.tsx` also exports `mount(root, { start, gallery })` and the screen and pipeline types, so the dev preview can mount the same app on fixture data. The live app starts `pipeline.start(ref, 'live')`; there is no gallery index yet, so its landing shows no example tiles.

**Run.** `npm run dev -w web` on port 5273; Vite proxies `/api` to the server dev runner on `http://localhost:8887`, so start `npm run dev -w server` too. `npm run build` writes `web/dist` from `index.html` only, which `scripts/scan-bundle.mjs` then checks (AC-21). `npm run test:e2e` runs the Playwright specs of `e2e/` against both dev servers; it uses the Chromium at `PW_CHROMIUM` or the newest one in the Playwright cache and never downloads a browser.

**Preview.** `http://localhost:5273/preview.html` mounts the app on `web/fixtures/`: five example pull requests whose groups and counts were recorded from the real engine (`runs.ts`, from the hero pairs of `packages/core`), local old and new implementations so the console answers, and one pull request per state. Addresses are the real routes (`?pr=owner/repo/n&fn=name`):

| `pr=` | Shows |
|---|---|
| `northwind-labs/storm-desk/412` | CSV split, two unsaid groups (`CellGrid`), the PR text denies any change |
| `pixelkit/imagery/88` | brightness, one described group (`BeforeAfterTable`) with a holds line |
| `ledgerline/billing/1290` | currency, unsaid `StringDiff`; `&fn=planSummary` is a `Tree`, not checked |
| `tablekit/aggregate/57` | group-by, described order change (`TwoLists`) |
| `harbor-crm/portal/203` | date parser, unsaid (`Calendar`) |
| `preview/nothing/1` | ran, nothing changed |
| `preview/mixed/2` | one change and one function per cannot-run reason (`&fn=readConfig`, …), one not analysed |
| `preview/failed/3`, `preview/github-limit/5` | stopped, with the pipeline's message |
| `preview/allowance/4` | ran, with the notice that the model's allowance is spent (labels not checked) |
| `preview/running/6` | stays in the run stage |
| `preview/empty/7` | no changed function to run |

`web/fixtures/tsconfig.json` type-checks the fixtures with the app (`tsc -p web/fixtures`, part of `npm run typecheck`). Fixtures are never imported by `web/src`.

**Modules.**

- `styles/`: `tokens.css` (colour in oklch, one amber accent, Geist and Geist Mono, type scale, spacing, radii, motion), `base.css` (reset, focus ring, buttons, chips, badges, cards, keyframes; under reduced motion nothing animates), `tracks.tsx` (the motif: the main and PR lines that part where behaviour diverges: `ForkGlyph`, `HeroTracks`, `RunTracks`).
- `views/`: one React component per view name of `packages/screen` (`views` record, keyed by `ViewName`), plus `Note` and the controls. They take resolved data (`Group`, `GroupToolResult`); the OpenUI adapter that feeds them from `Query` results comes with the pipeline.
- `screens/`: routing (History API, `/?pr=owner/repo/n&fn=name`; `link.ts` reads routes and pasted links), landing, analysis page on `AnalysisState` of the pipeline, states (stopped, notice, nothing to run), flag sheet. Tools are called the way a screen program calls them (`tools.probe`, `mark_intended`, `flag`). Until the views are wrapped for the OpenUI Renderer, a function's screen is rendered directly with the rules of `defaultScreen`. The one type no module owns yet (`GalleryTile`) is in `screens/pending-types.ts`.
- `flag/`: `flagComment` (a review comment in Markdown) and `flagTest` (a Vitest case that pins main's answer on the smallest input, written with `toSource`).

**Checks.** `e2e/ui/` runs on the preview at 390, 768 and 1440 px: every screen and state renders without a console error, no horizontal scroll, nothing outside the viewport or cut by its own box, no axe violation, the keyboard path landing → example → function → console → flag, the link field, the intended toggle, and no running animation under reduced motion. Each screen is saved full page to `test-results/ui-screens/` (git-ignored).

**Rules.** No `VITE_*` variable is named like a secret, and none holds one. Every request of ours goes to the same origin under `/api`. The web imports the rest of the repo only as `@unsaid/*` packages. Module arrows inside `web/src` are in the architecture map and checked by `npm run lint:deps`.
