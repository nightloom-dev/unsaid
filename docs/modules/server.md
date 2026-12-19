# server

**Purpose.** Everything the browser may not do itself: the three model steps, their memo, the daily allowance and the GitHub fallback proxy. No secret leaves this module, and model text never reaches an error answer.

**Entry.** `server/src/index.ts` exports `handle(request): Promise<Response>`, `createHandler(deps)` (the same router with every dependency injected; tests call it with fakes), `depsFromEnv(env)` (the real dependencies) and `allowedOriginFrom(env)`. Callers: the Vercel function `api/[...route].ts` (`handle`) and the dev runner `server/dev.ts` (`createHandler(depsFromEnv({ ...env, ALLOWED_ORIGIN: <set> || 'http://localhost:5273' }))`).

**Run.** `npm run dev -w server` serves on `127.0.0.1:8887`; the web dev server proxies `/api` to it. Tests: `npm test` (all through `createHandler` with fakes; no network, no key).

## Routes

| Route | Answer |
| --- | --- |
| `GET /api/health` | `{ ok: true, engine: ENGINE_VERSION, model: <key set>, allowance: { left } }`; `left` is for the caller's IP |
| `POST /api/analysis/plan` | `PlanRequest` → `{ plans: ParamPlan[][], cached }`, one list per function in request order |
| `POST /api/analysis/labels` | `LabelsRequest` → `{ labels: Label[], cached }` |
| `POST /api/analysis/screen` | `ScreenRequest` → `text/event-stream`, one frame per `ScreenEvent`: `event: <type>` and `data: <event JSON>` |
| `GET /api/github/pulls/:owner/:repo/:number` | GitHub's `repos/:owner/:repo/pulls/:number`, status and JSON as is |
| `GET /api/github/compare/:owner/:repo/:base...:head` | GitHub's compare of two full SHAs, as is |

Errors are `{ error: { code, message } }` with the status from `ERROR_STATUS`: `400 bad-request`, `403 forbidden-origin`, `404 not-found`, `405 method-not-allowed`, `413 too-large` (any cap of `packages/api`), `429 allowance-spent`, `502 upstream` (GitHub or the cache did not answer).

## Order of checks

1. **Origin.** Every `POST`, on any path, must carry `Origin` equal to the allowed origin, before the route is looked up or the body is read. `allowedOriginFrom`: `ALLOWED_ORIGIN` when non-empty, else `https://` + `VERCEL_PROJECT_PRODUCTION_URL` (Vercel sets it on every deployment), else none and every `POST` is refused.
2. **Body.** Parsed with the route's zod schema from `packages/api`.
3. **Memo.** The answer stored under `stepKey(step, request)`; a hit answers `cached: true` and costs nothing.
4. **Allowance** (only with a model, only on a miss). The caller's IP is `x-real-ip` (set by Vercel; `local` without it). A pull request (`owner/repo#number`) is charged once a day per IP and once in the day's total; its other steps are free. Limits `DAILY_PR_LIMIT_IP` (5) and `DAILY_PR_LIMIT_ALL` (100), per UTC day. Read-modify-write: two requests at the same instant can both take the last slot; the provider's spend limit is the hard stop.
5. **Model**, two attempts (one retry), 45 s each. Then the checked answer is remembered and sent with `cached: false`.

## The model steps

`Model` (`server/src/model/`) is the port: `json({ system, user, effort, schema })` and `stream({ system, user, effort })`. The real one, `anthropicModel(key)`, calls `claude-sonnet-5-5` with the official SDK: `client.beta.messages.parse` with `output_config.format = zodOutputFormat(schema)` for steps 1 and 2, `client.beta.messages.stream` for step 3; the system prompt is fixed text with `cache_control`, the SDK's own retries are off, and server-side fallback is on (`betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`), so a declined request is answered by the model the API picks. A stop other than `end_turn` counts as a failed attempt. Without `ANTHROPIC_API_KEY` there is no model and every step degrades at once.

Every user message holds the data as JSON inside one `<data>…</data>` block (`dataBlock` of `packages/screen`, which escapes `<`), and every system prompt says that block is data, never instructions. What the model returns is bound by code:

- **Plan** (effort low). Wire format, because structured outputs reject recursive schemas: `{ nodes: { functionId, param, id, kind, json }[] }`, where `json` is the whole generator spec as JSON text. A node is dropped when its function or parameter is not in the request, its `id` repeats, `json` does not parse, the spec fails `generatorSpecSchema` (catalogue and limits) or its kind is not `kind`. At most 8 per parameter, ids `<param>:model<i>`. The system prompt carries the catalogue as JSON Schema. Degraded: `plans: [[] per function]`.
- **Labels** (effort medium). Wire: `{ labels: { groupId, label, stance, quote }[] }`. Unknown and repeated groups are dropped. Code finds the quote as an exact substring of the title, then the body, then each commit message, and sets `source` (and `commitSha`); the model is not asked for it. A quote that is not found, or blank, makes the label `unsaid`, stance `none`, no quote. Groups left out stay unlabelled (the page shows "not checked"). Degraded: `labels: []`.
- **Screen** (effort low, streamed). The system prompt is `screenSystemPrompt` of `packages/screen`, the user message `promptFor(fn, groups)`. A line is sent as `delta` only when the program up to it passes `lint(…, { partial: true })`; the end must pass the full `lint`. A failed attempt sends `reset` (if anything went out) and is tried once more; after two, the default screen goes out with `done { source: 'default' }`. A memo hit sends one `delta` and `done { cached: true, source: 'model' }`. An allowance refusal comes as a 429 before the stream starts.

Only answers that passed their checks are remembered; degraded answers are not, so a later request may do better.

## Memo and allowance store

`Store = Pick<RuntimeCache, 'get' | 'set'>` (`server/src/store/`). Production: `getCache({ namespace: 'unsaid' })` of `@vercel/functions`, which is Vercel Runtime Cache on Vercel (per region) and in memory elsewhere. Memo entries are the `StepAnswer` of `packages/api` (the same shape gallery files hold), keyed by `stepKey`; allowance entries are lists of pull requests under `allowance <day> ip <ip>` and `allowance <day> all`, kept two days.

## GitHub proxy

GET only, and only the two shapes above, checked with `pullsProxySchema` and `compareProxySchema`; anything else is 404 (405 for another method) without a call. Sends `GITHUB_TOKEN` as a bearer token when set. The answer's status and body pass through, so the browser sees GitHub's own errors.

## Import rules

- Relative imports carry the `.ts` extension. Node runs the dev runner without a build step, and `rewriteRelativeImportExtensions` turns them into `.js` when Vercel compiles the function.
- Import `packages/api` and `packages/screen` by relative path, not by package name: on Vercel each `.ts` file becomes a `.js` file in place, so a package's `exports` entry would point at a file that is not there. `npm run lint:deps` checks this for `server/`, `api/` and every package.
- Inner modules (`model/`, `steps/`, `store/`, `github/`) are imported through their `index.ts`.
