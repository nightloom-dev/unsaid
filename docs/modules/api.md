# api

**Purpose.** The HTTP contract between the browser pipeline and the server, in one place: zod schemas with their inferred types, the caps, the error codes, the step key both sides compute, and the gallery file format. The web validates answers with the same schemas the server validates requests with.

**Entry.** `packages/api/src/index.ts` (`@unsaid/api` from `web/`, a relative path with `.ts` from `server/` and `packages/`). It imports only `packages/core`, and re-exports the core types the contract is made of (`ChangeKind`, `Example`, `Group`, `Outcome`, `ParamPlan`, `PrRef`, `ProbeResult`, `GeneratorSpec`) and `generatorSpecSchema`, so `packages/screen` and the server need no other package.

## Exports

| File | Names |
|---|---|
| `briefs.ts` | `LIMITS`, `nameSchema`, `shaSchema`, `prRefSchema`, `ParamBrief`, `functionBriefSchema` / `FunctionBrief`, `groupBriefSchema` / `GroupBrief`, `prTextSchema` / `PrText`, `labelSchema` / `Label` |
| `routes.ts` | `planRequestSchema` / `PlanRequest`, `planResponseSchema` / `PlanResponse`, `labelsRequestSchema` / `LabelsRequest`, `labelsResponseSchema` / `LabelsResponse`, `screenRequestSchema` / `ScreenRequest`, `screenEventSchema` / `ScreenEvent`, `ErrorCode`, `ERROR_STATUS`, `errorBodySchema` / `ErrorBody`, `healthSchema` / `Health`, `pullsProxySchema`, `compareProxySchema` |
| `gallery.ts` | `ENGINE_VERSION`, `StepRequests`, `Step`, `stepAnswerSchemas`, `StepAnswer<S>`, `stepKey(step, request)`, `galleryFileSchema` / `GalleryFile`, `galleryTileSchema` / `GalleryTile`, `galleryIndexSchema`, `recordingSchema` / `Recording` (what `?record` downloads), `galleryFromRecording(slug, recording, { model, recordedAt })` → `{ file, tile }` |

## Shapes

- `FunctionBrief { id, name, path, params: ParamBrief[], oldText, newText }`. `ParamBrief { name, typeText, optional, kind }`, `kind` being the parameter's `TypeShape` kind. Each text at most 200 lines and 16,000 characters.
- `GroupBrief` = `Group` without `examples`: `{ id, functionId, kind, path, count, minimal, holds }`. The minimal example as JSON at most 8,000 characters.
- `PrText { title, body, commits: { sha, message }[] }`, all of it at most 6,000 characters, at most 50 commits.
- `Label { groupId, label: 'described' | 'unsaid', stance: 'mentions' | 'denies' | 'none', quote: string | null, source: 'title' | 'body' | 'commit' | null, commitSha? }`. The schema holds the rules: quote and source are both set or both null, `described` needs a quote, `commitSha` is there exactly when the source is a commit.
- `POST /api/analysis/plan { pr, headSha, functions: FunctionBrief[1..6] } → { plans: ParamPlan[][], cached }`.
- `POST /api/analysis/labels { pr, headSha, text: PrText, groups: GroupBrief[1..40] } → { labels: Label[], cached }`.
- `POST /api/analysis/screen { pr, headSha, fn: FunctionBrief, groups: GroupBrief[0..20] } → text/event-stream` of `ScreenEvent`: `delta { text }` (append), `reset` (drop all text so far: the program failed a check and comes again), `done { cached, source: 'model' | 'default' }`, `error { error: { code, message } }`.
- `GET /api/health → { ok: true, engine, model: boolean, allowance: { left } }`.
- Errors `{ error: { code, message } }`; codes and statuses in `ERROR_STATUS`: `bad-request` 400, `forbidden-origin` 403, `not-found` 404, `method-not-allowed` 405, `too-large` 413, `allowance-spent` 429, `upstream` 502.
- Proxy paths: `pullsProxySchema { owner, repo, number }`, `compareProxySchema { owner, repo, base, head }` (full SHAs).

## Caps

`LIMITS`: 6 functions, 200 lines and 16,000 characters per side, 6,000 characters of PR text, 50 commits, 16 parameters, 40 groups for labels, 20 for a screen, 8,000 characters per minimal example, 12 `holds`, 300 characters per id. A schema issue over a cap is zod's `too_big`, or a custom issue with `params.tooLarge`; the server answers both with 413.

## Step key and gallery

`stepKey(step, request)` is the SHA-256 (lowercase hex) of the canonical JSON (keys sorted, `undefined` left out) of `{ engine: ENGINE_VERSION, step, request }`. It is async (Web Crypto) and the same in the browser and on the server. `StepAnswer<S>` is what is stored for a step, in the server memo and in a gallery file: `{ plans }`, `{ labels }`, or `{ text }` (the screen program). A gallery file `web/public/gallery/<slug>.json` is `{ slug, snapshot: PrSnapshot, recordedAt, model, engine, steps: Record<stepKey, StepAnswer> }`. A slug is `[a-z0-9-]{1,60}`. The index `web/public/gallery/_index.json` (no slug has an underscore) is a list of tiles `{ slug, ref, title, author, fn, verdict: { changes, described, unsaid } }`, one per file; `scripts/record-gallery` writes the file and puts its tile into the index (same slug replaced).
