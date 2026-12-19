# Unsaid: architecture map

Read this before opening code. Every file lives where this map says. If a new file has no place here, change the map first, in the same PR. In the repo this file is `docs/architecture/ARCHITECTURE.md`; the spec is `docs/spec/SPEC.md`.
Owners are the four work streams of the spec: **A** engine, **B** build and sandbox, **C** model, server and pipeline, **D** interface.

## Repo

```
packages/
  codec/               A  values as canonical JSON: encode, decode, same, show. Used by the core, the sandbox and the views
  core/                A  the pure engine: no network, no DOM, no Node built-ins
    src/discover/         TypeScript parser → exported functions on both sides, pairing, tiers, parameter shapes, literals, static "cannot run"
    src/domains/          shapes + literals + checked model proposals → input plan → arbitraries → inputs (seeded)
    src/diffrun/          sends batches through the Executor port, compares outcomes, same-input-twice probe, budgets
    src/shrink/           the smallest input that keeps the same divergence signature
    src/group/            signature, behaviour groups, counts, input properties that hold for a whole group
    src/*.ts              pr, functions, inputs, run: the types every stream shares; index.ts is the only entry
  api/                 C  HTTP contract web ⇄ server and the gallery file format: zod schemas, step keys
  screen/              C  the OpenUI library without React: view names, zod props, tool names, prompt, lint
server/                C  one entry src/index.ts: handle(Request) → Response; also /api/health
  src/model/              the three model steps (generators, labels, screen): prompts, structured output, checks
  src/memo/               step cache keyed by a hash of the input (Vercel Runtime Cache)
  src/allowance/          per-IP and global daily limits
  src/github-proxy/       GET-only fallback for the PR and compare endpoints
api/[...route].ts      C  Vercel function: calls server handle(), nothing else
web/                      Vite + React
  src/github/          B  PR link → snapshot (2 API calls); file reader at a commit (jsDelivr, then raw)
  src/bundle/          B  esbuild-wasm: virtual files, tsconfig paths, npm from the CDN, Node stubs → one script per side
  src/sandbox/         B  the Executor over the sandbox frame: message protocol, timeouts, Worker restarts
  sandbox/             B  sandbox.html (inline shim, strict policy) and the Worker runtime: frozen clock, seeded random, traps
  src/pipeline/        C  one analysis from link to verdict: stages, store, gallery mode, tools for Query and Mutation
  src/views/           D  OpenUI React components for packages/screen: table, calendar, two lists, string diff, cells, tree, console;
                          library.tsx adapts them to react-lang's Renderer
  src/screens/         D  landing with gallery, analysis page, verdict line, flag sheet, all states
  src/flag/            D  pure: a group → comment text and failing test (template, no model)
  src/styles/          D  colour tokens, type, the two-tracks motif
  public/gallery/      C  one JSON per hero PR: snapshot with pinned SHAs + recorded model steps; _index.json: the tiles
e2e/engine/            B  hero specs (@hero, never in CI), sandbox, determinism, limits
e2e/ui/                D  screens, console, flag, axe at three widths
e2e/fixtures/          B  our own fixture PR (old and new files) and recorded GitHub JSON
scripts/               C  verify, scan-bundle, record-gallery
docs/                  C  spec/, architecture/ (this map), research/ (hero list), modules/<module>.md
```

## Dependency rules

```
screens ─► views ─► packages/screen, packages/codec, packages/core (types)
screens ─► flag  ─► packages/codec, packages/core (types)
screens ─► pipeline ─► github, bundle, sandbox ─► packages/core (types), packages/codec
                    └► packages/api, packages/screen, packages/core
server ──► packages/api, packages/screen
packages/api ─► packages/core (types, generator schema) ─► packages/codec
core inside: diffrun ─► domains, shrink, group      shrink ─► domains      discover, domains, group ─► nothing
packages/screen ─► packages/api (types only)
packages/codec ─► nothing in the repo
```

Inside `packages/`, an import across packages is a relative path with the `.ts` extension, because the server loads these files directly; only `web/` imports the packages by name.

- **Arrows point one way.** The pure core is in the centre: discovery, input domains, differential run, shrinking, grouping. It reaches the outside only through two ports it defines: `FileReader` and `Executor`. Adapters (GitHub, bundler, sandbox, model, cache) and UI are at the edges. Nothing imports `web/src/screens`. `server/` and `web/` meet only through `packages/*`.
- **One entry per module:** `index.ts`. Other modules import only that entry. Each module's API is in `docs/modules/<module>.md`.
- **No `utils/`, `helpers/`, `common/` or `shared/`.** Code that two modules need belongs to the module that owns the idea, or to a `packages/*` contract. No file longer than about 300 lines.
- **PR code exists only as text outside `web/sandbox/`.** The bundler produces a string. Only the sandbox Workers evaluate it. The server, scripts, unit tests and CI never do.
- **Secrets live only in server env:** `ANTHROPIC_API_KEY`, optional `GITHUB_TOKEN` (public read only), `ALLOWED_ORIGIN`, `DAILY_PR_LIMIT_IP`, `DAILY_PR_LIMIT_ALL`. The web bundle has no `VITE_*` secrets. Fixtures live in `**/fixtures/` and are imported by tests only.
- **Checked by machine:** dependency-cruiser rules (the arrows, core purity, no-fixtures-in-prod, no sandbox import outside `web`), the lint rule that bans network and DOM globals in `packages/core` and `packages/codec`, file-size, secret and tone scans. All in `scripts/verify`; CI runs the same script.

## Runtime

```
browser tab (our origin)
  link ─► github ─► api.github.com  pulls/{n}, compare/{base}...{head}        (403/429 ─► /api/github/*)
                 └► cdn.jsdelivr.net/gh/…@sha/…, then raw.githubusercontent.com   files at merge base and head
  discover (TypeScript parser, loaded on demand) ─► FunctionPair[]
  bundle (esbuild-wasm) ─► cdn.jsdelivr.net/npm/<pkg>@<exact>/+esm ─► one script per side (text)
  pipeline ─► POST /api/analysis/plan ───► server ─► memo ─► model: generators
  core.run ─► Executor ─► sandbox frame (opaque origin, no network)
                             └► Worker(old) + Worker(new): frozen clock, seeded random, traps, timeouts
  groups   ─► POST /api/analysis/labels ─► server ─► memo ─► model: described / unsaid + quote
           ─► POST /api/analysis/screen ─► server ─► memo ─► model: OpenUI Lang (streamed)
  Renderer(response, library, toolProvider) ─► views ─ Query(group | probe) ─► store / sandbox
gallery: /gallery/<slug>.json holds the snapshot and the three recorded steps, so no /api and no GitHub API call
```

Order for one PR: fetch → discover → build → plan → run (shrink, group) → label → screen → verdict. Stages stream to the page as they finish. The live console calls `probe` on the same Executor; no model is involved.

## Interfaces (written first)

Outlines, not final code. A change needs the OK of the writer and of every user.

| File | Between | Outline |
|---|---|---|
| `packages/codec/src/index.ts` (A) | core, sandbox runtime, views, flag | `Encoded` = a JSON value; non-JSON values are tagged objects `{ $: 'undefined' \| 'nan' \| 'inf' \| '-inf' \| '-0' \| 'bigint' \| 'date' \| 'map' \| 'set' \| 'bytes' \| 'regexp' \| 'error' \| 'instance' \| 'unsupported', … }` · `encode(value: unknown): Encoded` · `decode(e: Encoded): unknown` · `same(a: Encoded, b: Encoded): boolean` · `show(e: Encoded): string` |
| `packages/core/src/pr.ts` (A) | github (B) → discover (A), pipeline (C), api (C) | `PrRef { owner, repo, number }` · `Side = 'old' \| 'new'` · `PrSnapshot { ref, url, title, body, author, merged, oldSha /* merge base */, newSha /* head */, commits: { sha, message }[], files: { path, previousPath?, status }[] }` · port `FileReader = (side: Side, path: string) => Promise<string \| null>` |
| `packages/core/src/functions.ts` (A) | discover (A) → bundle (B), pipeline (C), views (D) | `TypeShape` with kinds `string, number, boolean, bigint, date, null, undefined, literal, enum, array, tuple, object, union, bytes, map, set, unknown, unsupported` · `Param { name, shape, optional, typeText }` · `CannotRun { code, detail }`, codes `added, removed, unsupported-param, node-builtin, import-unresolved, network, dom, file-system, database, hidden-state, eval, build-failed, too-large, limit` · `FunctionPair { id, name, old: { path, exportName } \| null, new: { path, exportName } \| null, tier: 1 \| 2, async, params: Param[], oldText, newText, literals: { numbers, strings }, cannotRun? }` · `discover(snapshot: PrSnapshot, read: FileReader): Promise<FunctionPair[]>` |
| `packages/core/src/inputs.ts` (A) | domains (A) ⇄ model step 1 (C) | `GeneratorSpec`, the typed catalogue, kinds `constant, boolean, integer, float, string, tokens, template, date, bytes, array, tuple, record, oneOf, nullable` (each with bounded sizes) · `generatorSpecSchema` (zod) · `ParamPlan { param, specs: { id, source: 'type' \| 'literal' \| 'model', spec: GeneratorSpec }[] }` · `InputPlan { functionId, seed, runs, params: ParamPlan[] }` · `planInputs(pair: FunctionPair, proposed?: ParamPlan[]): InputPlan` (drops invalid proposals, always keeps the type and literal specs) |
| `packages/core/src/run.ts` (A) | diffrun (A) ⇄ sandbox (B); group (A) → pipeline (C), views and flag (D), model steps 2–3 (C) | `Outcome = { kind: 'return', value: Encoded } \| { kind: 'throw', name, message } \| { kind: 'timeout' } \| { kind: 'blocked', reason: CannotRun }` · `RunEnv { timeZone, locale, frozenNow }` · port `Executor { env(): Promise<RunEnv>; call(side: Side, functionId: string, batch: Encoded[][]): Promise<Outcome[]>; dispose(): void }` · `ChangeKind = 'now-throws' \| 'no-longer-throws' \| 'error-changed' \| 'type-changed' \| 'length-changed' \| 'order-changed' \| 'number-changed' \| 'text-changed' \| 'value-changed' \| 'timeout-changed'` · `Example { args: Encoded[], old: Outcome, new: Outcome, specIds: string[] }` · `Group { id /* hash of the signature */, functionId, kind: ChangeKind, path, count, minimal: Example, examples: Example[] /* ≤ 20 */, holds: string[] }` · `FunctionReport { functionId, status: 'ran' \| 'cannot-run' \| 'not-analysed', cannotRun?, inputsRun, agreed, groups: Group[], env: RunEnv, seed, ms }` · `run(pair, plan: InputPlan, exec: Executor, onProgress?): Promise<FunctionReport>` · `probe(pair, args: Encoded[], exec: Executor): Promise<{ old: Outcome, new: Outcome, same: boolean }>` |
| `packages/api/src/index.ts` (C) | pipeline (C) ⇄ server (C); gallery files | `FunctionBrief { id, name, path, params, oldText, newText }` (texts capped) · `GroupBrief { id, functionId, kind, path, count, minimal, holds }` · `PrText { title, body, commits }` · `Label { groupId, label: 'described' \| 'unsaid', stance: 'mentions' \| 'denies' \| 'none', quote: string \| null, source: 'title' \| 'body' \| 'commit' \| null, commitSha? }` · `POST /api/analysis/plan { pr, headSha, functions: FunctionBrief[] } → { plans: ParamPlan[][], cached }` (the model's own wire format is a flat node list `{ functionId, param, id, kind, json }`, because recursive schemas are rejected) · `POST /api/analysis/labels { pr, headSha, text: PrText, groups: GroupBrief[] } → { labels: Label[], cached }` · `POST /api/analysis/screen { pr, headSha, fn: FunctionBrief, groups: GroupBrief[] } → text/event-stream` with `delta` (OpenUI Lang text), `done { cached }`, `error` · `GET /api/github/pulls/:owner/:repo/:number`, `GET /api/github/compare/:owner/:repo/:basehead` (fallback, GitHub JSON as is) · `GET /api/health → { ok, engine, model, allowance }` · errors `{ error: { code: 'allowance-spent' \| 'too-large' \| 'declined' \| 'upstream' \| 'bad-request', message } }` · `stepKey(step, payload): string` (sha-256 of canonical JSON, same on both sides) · `GalleryFile { slug, snapshot: PrSnapshot, recordedAt, model, engine, steps: Record<stepKey, unknown> }` |
| `packages/screen/src/index.ts` (C) | model step 3 and lint (C) ⇄ views (D) | View specs `{ name, description, props: zod object }[]`, no React: `FunctionScreen(fn, children)` · `GroupCard(group, view)` · `BeforeAfterTable(group)` · `Calendar(group)` · `TwoLists(group)` · `StringDiff(group)` · `CellGrid(group)` · `Tree(group)` · `ValueDiff(group)` · `Console(fn, controls)` with controls `TextInput(param)`, `NumberInput(param)`, `DateInput(param)`, `Toggle(param)`, `Select(param)`, `ListInput(param)`, `JsonInput(param)` · `Note(text)`. Query tools: `group({ id }) → Group & { label? }`, `probe({ fn, args }) → { old, new, same }`. Mutation tools: `mark_intended({ group })`, `flag({ group })`. `promptFor(fn: FunctionBrief, groups: GroupBrief[]): string` · `lint(program: string, known: { functionId, groupIds, params }): { ok: true } \| { ok: false, errors: string[] }` (unknown component or id, number literal, digit in text, text over 80 characters) · `defaultScreen(fn, groups): string` |
| `web/src/github/index.ts` (B) | pipeline (C) | `parsePrUrl(text: string): PrRef \| null` · `loadSnapshot(ref: PrRef): Promise<PrSnapshot>` · `reader(snapshot: PrSnapshot): FileReader` |
| `web/src/bundle/index.ts` (B) | pipeline (C) → sandbox (B) | `Built { side, path, code /* one script, registers the exports */, exports: string[], resolved: { pkg, version }[], bytes }` · `build(side: Side, snapshot: PrSnapshot, path: string, exportNames: string[], read: FileReader): Promise<Built \| { cannotRun: CannotRun }>` |
| `web/src/sandbox/index.ts` (B) | pipeline (C) → core port | `createExecutor(old: Built, next: Built, pairs: FunctionPair[], opts: { callTimeoutMs: number }): Promise<Executor>` (a pair says which export it is on each side) |
| `web/src/pipeline/index.ts` (C) | screens (D) | `Stage = 'fetch' \| 'discover' \| 'build' \| 'plan' \| 'run' \| 'label' \| 'screen' \| 'done' \| 'failed'` · `AnalysisState { stage, snapshot?, functions: { pair: FunctionPair, report?: FunctionReport, labels: Label[], screen: { text, streaming, source: 'model' \| 'default' }, intended: string[], resolved: { pkg, version }[] }[], verdict?: { changes, described, unsaid, intended, notChecked, cannotRun }, error? }` · `start(ref: PrRef, mode: 'live' \| { gallery: GalleryFile }): { subscribe(fn), tools /* map for the Renderer's toolProvider */, cancel() }` |

## Stack

- **Language:** TypeScript 6.0.3 for our code and, as a parser library, in the browser (7.x is a native build shipped as platform binaries; see the spec, Appendix A, V4). Node 24, npm workspaces.
- **Web:** Vite 8.4, React 19.3, `@openuidev/react-lang` 1.3.1, `esbuild-wasm` 0.28.2, `fast-check` 5.0.1 with `pure-rand` 8.4, zod 4.6, `lucide-react` 1.94, `@fontsource-variable/geist` and `geist-mono` 5.3.
- **Server:** `@openuidev/lang-core` 1.3.1 (prompt, parser), `@anthropic-ai/sdk` 1.23 with model `claude-sonnet-5-5`, `@vercel/functions` 4.0 (`getCache`), zod. Install scripts of `@openuidev/lang-core` are blocked in the root `package.json`.
- **Tests:** vitest 5.1, Playwright 1.66 (Chromium; Firefox and WebKit for the sandbox specs), `@axe-core/playwright` 4.14, dependency-cruiser 18.9.
- **Hosting:** Vercel Hobby (static `web/dist` + `api/[...route].ts`). Dev: web on 5273, server runner on 8887 (Vite proxies `/api`), never port 3000.
- **CI (GitHub Actions):** `ci.yml` (`scripts/verify`, unit tests, fixture e2e, never `@hero`), `deploy.yml` (green `main` → `vercel deploy --prod`).
