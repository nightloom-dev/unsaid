# pipeline

**Purpose.** One analysis from a pull request to its verdict, for the screens: fetch → discover → build → plan → run → label → screen → done. It owns the analysis state and the tools a screen program calls.

**Entry.** `web/src/pipeline/index.ts`.

| Name | Shape |
|---|---|
| `start(ref: PrRef, mode: 'live' \| { gallery: GalleryFile })` | `Analysis { subscribe(listener) → unsubscribe, tools, recording(), dismissFlag(), cancel() }`. `subscribe` calls at once with the current state, then on every change; `dismissFlag()` sets `flagged` back to null when the flag sheet closes |
| `AnalysisState` | `{ stage, snapshot?, functions: FunctionState[], verdict?, error?, notice?, flagged, files?, skipped? }`: `files` is `{ done, total }` of the changed source files discovery reads, `skipped` the changed files it does not read, `{ path, reason }[]` |
| `FunctionState` | `{ pair, progress?, report?, labels, screen: { text, streaming, source: 'model' \| 'default' } \| null, intended, resolved }` |
| `Verdict` | `{ changes, described, unsaid, intended, notChecked, inputs, found, ran, cannotRun, notAnalysed }` |
| `tools` | the Renderer's `toolProvider`: `group`, `probe`, `mark_intended`, `flag` (see `docs/modules/screen.md`) |
| `loadGallery(slug)` | `/gallery/<slug>.json`, checked with `galleryFileSchema` |
| `loadGalleryIndex(fetch?)` | `/gallery/_index.json`, checked with `galleryIndexSchema`: `GalleryTile[]`; `[]` when there is none (not found, not JSON, no answer) |
| `parsePrUrl`, `functionBrief` | re-exported for the screens: the GitHub module's link parser, and the brief `defaultScreen` takes |
| `PR_LIMITS` | 12 functions run, 60 s of runs per pull request (from the start of the run stage), 200 ms per call, 15 s for discovery |

## Behaviour

- **State.** Only `reduce(state, action)` changes it. Once the stage is `done`, `verdict` follows every change (a group marked intended moves out of described, unsaid or not checked). `found = ran + cannotRun + notAnalysed` always (INV-10): a function without a report counts as not analysed. `error` is set only when the analysis stops (`failed`: the pull request could not be read, discovery failed). `notice` says a model step was not available (`allowance-spent`, `upstream`, …); the analysis goes on without it. `flagged` is the group whose flag sheet the `flag` tool opened.
- **Discovery.** Test files (`__tests__/`, `__mocks__/`, `*.test.*`, `*.spec.*`, `*.stories.*`) are not read, and at most 60 changed source files are (`.ts`/`.js` before `.tsx`/`.jsx`); each file left out is in `skipped` with its reason, and the page lists them. `files` counts the files done as discovery goes. Discovery that has not finished after 15 s (the compiler and the file reads; a host gets 8 s per file) stops the analysis with that reason.
- **Functions.** In run order (`order.ts`, also the order on the page): plain functions first, then React components and hooks (a PascalCase name in a `.tsx`/`.jsx` file, or `use…`), then request handlers (`GET`, `POST`, …, a `route`/`middleware` file, `pages/api/`); inside each, tier 1 before tier 2, then by id. Static "cannot run" first, then the first 12 runnable functions in that order; the rest are not analysed (`limit`). One build per side per changed file, one executor per file; a build that fails gives every function of the file a "cannot run" card. A function reached more than 60 s after the run stage started is not analysed; fetching, the compiler, the builds and the model's plan step (up to 2 × 45 s) do not count, or a slow plan would leave nothing to run. Progress of each run arrives as `progress` on its function.
- **Model steps.** Plan in pieces of 6 functions, while the bundles build; labels in pieces of 40 groups, after all runs; screens per function, in parallel, at most 20 groups each. A function that ran without groups gets the default screen without a request. Requests are cut to the caps of `packages/api` (`briefs.ts`), so the server never answers `too-large`.
- **Screens.** `delta` appends, `reset` clears. Every delta is checked with `lint(…, { partial: true })` and the end with the full `lint` (INV-4); anything that fails, an `error` event, a refused request or `done { source: 'default' }` gives the default screen.
- **Live and gallery.** Live mode asks GitHub through the adapters and the server through `/api/analysis/*`. Gallery mode takes the snapshot and every step answer from the file, found by `stepKey` of the same request; a missing answer degrades like a failed step. It makes no `/api` call (INV-8); files still come from jsDelivr, and the runs happen live. `recording()` gives the answers a run used, keyed by `stepKey`: the `steps` of a gallery file (`scripts/record-gallery`).
- **Console.** `probe` runs on the executor of the function's file, which stays alive until `cancel()`. With every argument still `null` it answers `{}` without a call.

## Adapters

`createPipeline(adapters)` (in `analyse.ts`) takes `loadSnapshot`, `reader`, `build`, `createExecutor` (the outlines of `web/src/github`, `bundle`, `sandbox`), `fetch` and `now`. `adapters.ts` wires the real ones. Tests run the whole path on the core's heroes with `localExecutor` and a stand-in server.
