# web engine: github, bundle, sandbox (stream B)

**Purpose.** The three browser adapters between a pull request link and the core's two ports: `web/src/github` gives the `PrSnapshot` and the `FileReader`, `web/src/bundle` turns one side of one changed file into a Worker script, `web/src/sandbox` runs two such scripts and is the core's `Executor`. `web/sandbox/` holds what runs inside the sandbox: the frame script and the Worker runtime. The pipeline uses them through `web/src/pipeline/adapters.ts`.

**Entries.** `web/src/github/index.ts`, `web/src/bundle/index.ts`, `web/src/sandbox/index.ts`. They import the core as types only, and nothing else of the web.

## API

| Module | Names |
|---|---|
| `github` | `parsePrUrl(text): PrRef \| null` · `loadSnapshot(ref, options?): Promise<PrSnapshot>` · `reader(snapshot, options?): FileReader` · `GithubOptions { fetch?, api?, proxy?, fileHosts? }` |
| `bundle` | `build(side, snapshot, path, exportNames, read, options?): Promise<Built \| { cannotRun }>` · `Built { side, path, code, exports, resolved: { pkg, version }[], bytes }` · `BuildOptions { npmImports? = true, fetchText? }` · `LIMITS { files: 60, bytes: 2 MB }` |
| `sandbox` | `createExecutor(old: Built, next: Built, pairs: FunctionPair[], { callTimeoutMs }): Promise<Executor>` · `frameCsp(hash)` |

## github

- `parsePrUrl` takes `https://github.com/o/r/pull/12`, with or without the scheme, `www.`, `/files`, `/commits`, `/checks`, a query or a hash. Anything else is `null`.
- `loadSnapshot` sends exactly two GET requests to `api.github.com`: `pulls/{n}`, then `compare/{base.sha}...{head.sha}`. `oldSha` is the compare's `merge_base_commit`, `newSha` is `head.sha`; commits and files come from the compare. On 403, 429 or a network failure each request is sent once more to the same-origin proxy of stream C, `/api/github/pulls/o/r/n` and `/api/github/compare/o/r/base...head`. A 404 says "no public pull request". No token, no other method (INV-6).
- `reader` reads `cdn.jsdelivr.net/gh/o/r@sha/path`, then `raw.githubusercontent.com/o/r/sha/path`. A 404 from a host is `null` (no such file); any other failure tries the next host; when all fail the promise rejects naming the last URL. Answers are cached per side and path.

## bundle

- esbuild-wasm 0.28.2, initialised once per page from the `esbuild.wasm` asset of our origin. One `build` call is one esbuild run over a virtual file system, `iife`, `esnext`, `"use strict"`, `process.env.NODE_ENV` = `"production"`.
- The script is: the Worker runtime (`web/sandbox/runtime.ts` with the codec, bundled from their sources) first, then the module, then `register({ name: export })`. The runtime's top level runs before the module's, so the module only ever sees the fixed surroundings.
- Repo imports: relative paths through `candidates` (`./x.js` → `x.ts`, `x.tsx`, `x.js`; a bare path tries `.ts .tsx .js .jsx .mjs .cjs .json`, `/index.*`, then `.d.ts` as an empty module); root `tsconfig.json` `paths` (comments and trailing commas allowed), then `baseUrl`. JSX and class options of that config go to esbuild.
- npm imports: the nearest `package.json` above the importing file that lists the package (an `npm:` alias is followed); version = the lowest version its range allows (`exactVersion`, never a range, INV-9; `*`, tags, `>x`, git and file sources have none: "cannot run"). URL `https://cdn.jsdelivr.net/npm/<pkg>@<exact>[/<subpath>]/+esm`, fetched on the host and inlined, cached for the page. Imports inside it follow jsDelivr URLs only. `resolved` lists every package at the version loaded. With `npmImports: false` (cut plan row 2) a package import is `import-unresolved: imports <pkg>`.
- Every failure is a `cannotRun`, never a throw: `import-unresolved` (with the specifier), `node-builtin` (with the module), `too-large`, or `build-failed` with the first esbuild error as `file:line: text`.

## sandbox

- A hidden `<iframe sandbox="allow-scripts">` with `srcdoc`: a `<meta>` policy `default-src 'none'; script-src 'sha256-<frame.js>'; worker-src blob:` (the hash is computed by the host), then `web/sandbox/frame.js` as the only script. Opaque origin: no cookies, storage or same-origin access of ours. No `connect-src`, so `fetch`, XHR, WebSocket, EventSource, `importScripts` and `import()` are refused by the browser (INV-2, AC-09); the frame never evaluates code.
- One Worker per side from a `blob:` URL; host and frame talk over one `MessagePort`. Calls of one side run one batch at a time, in order. The frame times each call: over `callTimeoutMs` the call is `timeout`, the Worker is replaced (module state is lost) and the rest of the batch goes to the fresh Worker. A Worker that does not report ready within 5 s answers `timeout` for every call; a module that throws while it loads answers that outcome for every call.
- Arguments are decoded fresh inside the Worker for every call; results are encoded there with the codec, so the host only compares canonical values.
- Fixed for every call (`env()` reports it): `Date.now()` and `new Date()` are 2026-01-01T00:00:00Z; **the time zone is UTC** (local getters, setters, `toString`, parsing of local text, `getTimezoneOffset`, `toLocale*` and `Intl.DateTimeFormat` all use UTC); **the locale is `en-US`** for every `Intl` constructor, `toLocale*`, `localeCompare` and `navigator.language`; `Math.random`, `crypto.getRandomValues` and `crypto.randomUUID` restart from one seed; `performance.now()` is 0; timers made by a call are cleared after it. So groups never depend on the visitor's zone or locale (checked in Tokyo/ja-JP and Los Angeles/de-DE).
- Traps turn a reach into `blocked` with its reason, even when the code catches the error: network APIs (`network`), `location` (`dom`), `indexedDB` (`database`); and from the error itself: `EvalError` (`eval`, the policy has no `unsafe-eval`), a failed `import()` or `fetch` (`network`), `document`/`window`/... not defined (`dom`), `process`/`require`/`Buffer`/... not defined (`node-builtin`).
- `call` rejects only for an unknown `functionId` or side, after `dispose`, or when the frame stops answering (sandbox lost). `dispose` removes the frame.

## Limits

- A Node built-in import fails the whole file's build (`node-builtin`), also when only a sibling function uses it; a throw-on-use stub would let the others run.
- Lockfiles are not read: the lowest version of the range, as the spec says. No esm.sh fallback.
- Local date text that is not ISO and falls in a daylight-saving gap of the visitor's real zone is read one gap off.
- If the app page gets a CSP, it must allow `'wasm-unsafe-eval'` and `worker-src blob:` (esbuild), and the frame's script hash (a `srcdoc` frame also obeys its parent's policy).

## Tests

- Unit (`vitest`): `github/index.test.ts` (link forms, two GETs, merge base, proxy fallback, file hosts, only allowed request shapes), `bundle/resolve.test.ts` (exact versions, never a range, specifiers, tsconfig), `sandbox/index.test.ts` (policy string, frame document and hash).
- Playwright (`e2e/engine/`, harness page `e2e/engine/harness.html` served by the web dev server under `/@fs/`): `npx playwright test -c e2e/engine/playwright.config.ts` starts Vite on 127.0.0.1:5291. `sandbox.spec.ts` (values, no network with a positive control, blocked reasons, timeout and restart, load failures, fixed surroundings in two zones), `build.spec.ts` (alias re-export, `.js` → `.ts`, exact npm URL, flag off, Node built-in; one real jsDelivr check tagged `@net`), `heroes.spec.ts` (`@hero`: the core's five hero fixtures through the real bundle and sandbox give the same counts, groups and minimal examples as the core's in-process run). CI must leave out `@hero` (INV-1).
