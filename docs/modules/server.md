# server

**Purpose.** Everything the browser may not do itself: the model calls, their cache, the daily allowance and the GitHub fallback proxy. No secret leaves this module. For now it only answers the health check.

**Entry.** `server/src/index.ts` exports `handle(request: Request): Promise<Response>` and `createHandler(deps)` (the same router with the allowed origin and the model flag injected, used by tests). Two callers: the Vercel function `api/[...route].ts` and the dev runner `server/dev.ts`.

**Run.** `npm run dev -w server` serves `handle()` on `127.0.0.1:8887` and reads `.env` at the repo root if it exists (names in `.env.example`). The web dev server proxies `/api` to it. Tests: `npm test`.

**Routes so far.**

| Route | Answer |
| --- | --- |
| `GET /api/health` | `{ ok: true, model }`. `model` says whether `ANTHROPIC_API_KEY` is set. The fields `engine` and `allowance` of the map's outline arrive with `packages/api` and the allowance module. |

Errors are `{ error: { code, message } }`. The router's own codes: `403 forbidden-origin`, `404 not-found`, `405 method-not-allowed`.

**Origin check.** Every `POST`, on any path, must carry `Origin` equal to `ALLOWED_ORIGIN`. It is the first check, before the route is looked up or the body is read. Unset, it is the web dev origin `http://localhost:5273`; production must set it or every `POST` is refused.

**Import rules.**
- Relative imports carry the `.ts` extension. Node runs the dev runner without a build step, and `rewriteRelativeImportExtensions` turns them into `.js` when Vercel compiles the function.
- Import `packages/api` and `packages/screen` by relative path (`../../packages/api/src/index.ts`), not by package name: on Vercel each `.ts` file becomes a `.js` file in place, so the package's `exports` entry would point at a file that is not there. The same holds for every file the function reaches through them. `npm run lint:deps` checks this for `server/`, `api/`, `packages/api` and `packages/screen`.
