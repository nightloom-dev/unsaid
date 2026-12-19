# web

**Purpose.** The browser app (Vite + React 19): the landing page, the analysis page of one pull request (stage progress, verdict line, function list, one screen per function) and the flag sheet. The interface is the product, so every view is built for what it shows, and every number on screen comes from a run.

**Entry.** `web/index.html` (root `data-app="live"`) loads `web/src/main.tsx`, which loads the fonts and the design tokens and mounts `App` with a `Start` and a gallery. `main.tsx` also exports `mount(root, { start, gallery })` and the screen and pipeline types, so the dev preview can mount the same app on fixture data. The live app loads the gallery index (`loadGalleryIndex`, `/gallery/_index.json`; none is an empty gallery) before it mounts: the landing shows those tiles, and a pull request with a tile starts from its gallery file (`start(ref, { gallery: await loadGallery(slug) })`), any other live. `Start` returns a promise for that reason. `index.html` and `preview.html` set react-lang's `openui.devtools.autoMount` flag, so dev never fetches the OpenUI devtools from a CDN (a build drops that code anyway).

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

`web/fixtures/tsconfig.json` type-checks the fixtures with the app (`tsc -p web/fixtures`, part of `npm run typecheck`). Fixtures are never imported by `web/src` code, only by its tests. The preview's tools answer `group` from the fixture state, so its screens run through the Renderer like live ones.

**Modules.**

- `styles/`: `tokens.css` (colour in oklch, one amber accent, Geist and Geist Mono, type scale, spacing, radii, motion), `base.css` (reset, focus ring, buttons, chips, badges, cards, keyframes; under reduced motion nothing animates), `tracks.tsx` (the motif: the main and PR lines that part where behaviour diverges: `ForkGlyph`, `HeroTracks`, `RunTracks`).
- `views/`: one React component per view name of `packages/screen`, plus `Note` and the controls. They take resolved data (`Group`, `GroupToolResult`). `library.tsx` is the react-lang library: each spec of `packages/screen` with an adapter that turns the Renderer's evaluated arguments into a view's props. A `GroupCard` whose `Query("group")` has not answered (always while the program streams: react-lang runs no query then) is a placeholder card; `intend` and `flag` run their action plans with `useTriggerAction`; group views render only with a group result; the console's values go into the `$variables` its controls are bound to (as form fields, so an encoded bigint `{ $, value }` is read back whole), and its answer is the result of the `probe` query. `ScreenContext` gives the adapters what a program does not carry: the pair, the report, the resolved packages and the console's starting input.
- `screens/`: routing (History API, `/?pr=owner/repo/n&fn=name`; `link.ts` reads routes, whose `pr=owner/repo/n` passes the GitHub module's `parsePrUrl` through the pipeline, like a pasted link), landing (tiles from the gallery index), analysis page on `AnalysisState` of the pipeline, states (stopped, notice beside the verdict, nothing to run), flag sheet. `FunctionView` renders a function's `screen.text` with `Renderer.Root` and `Renderer.Content`, the library and the pipeline's `tools` as `toolProvider`. It shows the model's program while it passes `lint` (`{ partial: true }` while it streams), else `defaultScreen(functionBrief(pair), groups)` through the same Renderer; a parser or runtime error the Renderer reports on a model program switches to the default too. A `probe` that rejects answers `{ failed }`, which the console prints, so the Renderer never hides the screen for a query error. Before a program exists (the run, cannot run, not analysed) the function's state shows directly. The flag sheet opens on `flagged` and closes with `dismissFlag()`.
- `flag/`: `flagComment` (a review comment in Markdown) and `flagTest` (a Vitest case that pins main's answer on the smallest input, written with `toSource`).

**Checks.** `screens/function-view.test.tsx` (happy-dom) renders programs through the Renderer: every component reaches its view and tool, a program that fails lint falls back to the default one through the Renderer, a streamed program grows. Test files that render React or reach the pipeline's index (whose sandbox and bundler use Vite imports) end in `.test.tsx` and are type-checked by `web/tsconfig.json`. `e2e/ui/` runs on the preview at 390, 768 and 1440 px: every screen and state renders without a console error, no horizontal scroll, nothing outside the viewport or cut by its own box, no axe violation, the keyboard path landing → example → function → console → flag, the link field, the intended toggle, and no running animation under reduced motion. Each screen is saved full page to `test-results/ui-screens/` (git-ignored).

**Rules.** No `VITE_*` variable is named like a secret, and none holds one. Every request of ours goes to the same origin under `/api`. The web imports the rest of the repo only as `@unsaid/*` packages. Module arrows inside `web/src` are in the architecture map and checked by `npm run lint:deps`.
