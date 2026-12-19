# Unsaid: build spec

Status: draft for the owner's OK, 2026-12-19. After the OK this file becomes `docs/spec/SPEC.md` and only a human edits it.
Contest: Burn The Chat (OpenUI buildathon), track Application ("Slow Burn").
Submission closes **Mon 2026-12-21 07:59 UTC** [verified V1]. Our own deadline: **Mon 2026-12-21 04:00 UTC**, with the video done.
Code map: `ARCHITECTURE.md` (next to this file).
Labels: **[verified Vn]** = checked on 19.12; the URL or command is entry Vn in Appendix A. **[unverified]** or **[unverified Un]** = not checked; the list is in Appendix A.

## 1. Goal, user and judge view

**Goal.** You paste a link to a GitHub pull request written by an AI coding agent. For each changed exported pure function, Unsaid builds the old and the new version and runs them side by side in your browser on many generated inputs. It shows the behaviour changes and marks which of them the PR text does not mention. One question: "did this PR change something it did not say?" One verdict line: "3 behaviour changes: 2 described, 1 unsaid".

**User.** A developer who reviews pull requests from AI coding agents. They open Unsaid with each PR. Copilot coding agent alone has 342,275 merged TypeScript PRs in public repos [verified V2].

**What the judge sees.** A real merged PR that says "no user-facing behavioral changes". Ten seconds after the paste, two tracks split on screen and a card shows the exact input where old and new differ, next to the PR's own sentence. The next function gets a different screen. Every value on screen comes from a run in the judge's own browser.

**Judging.** Usefulness, interface fit and UX polish [verified V1]. The deliverable is a demo video of about one minute, a repo link and a public post; a live link is a bonus [unverified U1].

**Where OpenUI does real work.**
- The screen for each function is an OpenUI Lang program written by a model. It picks views from our library, so a price formatter and a date parser get different screens.
- Views read run results through OpenUI `Query` tools. The live console re-runs both versions on the user's own input through the same tools, with no model call.
- Taps ("this is intended", "flag") are OpenUI actions and `Mutation` tools. The user taps; the only typing is the pasted link and their own test input.

## 2. Decisions this spec fixes

| Topic | Decision | Why |
|---|---|---|
| Stack | TypeScript everywhere. Vite + React web app. OpenUI React renderer `@openuidev/react-lang` with our own component library. A small server for the model calls, the cache and a GitHub fallback proxy | Given. The renderer API and the `Query` / `Mutation` tool hook are read in the package types [verified V7] |
| Where PR code runs | **Only in the visitor's browser, in a sandbox with no network.** Never in Node, on the server or in CI | Given. Safe for us, free for us, and the visitor can see it happen |
| Sandbox shape | A hidden `<iframe sandbox="allow-scripts">` with a `srcdoc` document. Inside it, one dedicated Worker per side (old, new) is made from a Blob. Policy of the frame, set by a `<meta>` tag in the `srcdoc`: `default-src 'none'; script-src 'sha256-<frame script>'; worker-src blob:` (the host computes the hash). A `srcdoc` frame also obeys its parent page's policy. At start the frame runs a probe Worker that tries the network around the traps (the `WorkerGlobalScope` prototype `fetch`, a nested Worker) and refuses to run if any request succeeds | Without `allow-same-origin` the frame gets an origin that fails every same-origin check, so no cookies or storage of our site [verified V15]. A Worker from a `blob:` URL inherits the policy of the document that made it [verified V15]. With `default-src 'none'` and no `connect-src`, `fetch`, XHR, WebSocket and `importScripts` of a URL should be blocked in those Workers; AC-09 proves it [unverified U3]. A Worker can be terminated on timeout. `'self'` is not used in the policy, because its meaning in an opaque origin is [unverified U3] |
| Sandbox plan B | If a Blob Worker cannot start in the sandboxed frame (M0 check): a same-origin Worker served from a static file with its own `Content-Security-Policy` response header | A Worker loaded from a network URL takes the policy of its own response [verified V15]. Weaker: same origin as the app. We keep no secrets in origin storage |
| Old and new commit | **old = merge base** of `base.sha` and `head.sha`; **new = `head.sha`** | `base.sha` is the tip of the base branch, not the fork point. For hero H1, `base.sha` `dfe2bd0` is 30 commits past the merge base `21b69e6` [verified V10] |
| GitHub access | The browser calls `api.github.com` directly: 2 requests per PR (`pulls/{n}` and `compare/{base}...{head}`). File contents come from `cdn.jsdelivr.net/gh/…@sha/…`, then `raw.githubusercontent.com`. On 403 or 429 the browser retries through our proxy, which may hold a read-only token | Unauthenticated limit is 60 requests an hour per IP; `api.github.com` sends `access-control-allow-origin: *` [verified V10]. 2 requests per PR gives 30 PRs an hour per visitor. Both file hosts send CORS `*` and identical bytes [verified V11]. `compare` returns the merge base, the changed files and the commit messages in one response [verified V10] |
| Scope of functions | Exported functions in changed `.ts .tsx .js .jsx .mjs` files whose parameters are plain values. Export forms: `export function`, `export const f = (…) =>`, `export { f }` lists, `export default function`, and re-exports `export { f } from` | Given, plus a finding: only 2 of the 5 heroes use `export function`. H1 is an exported arrow constant, H4 and H5 use export lists, H3 becomes a re-export through a path alias [verified V12] |
| "Changed" | Tier 1: the function's own text differs (comments and whitespace ignored). Tier 2: same text, but it references a changed top-level declaration of its file or imports a changed relative file. A function on one side only gets a card "added" or "removed" and is not run | A helper can change behaviour of a function whose own body is the same |
| Not runnable | A function that touches the network, the file system, the DOM, a database, module state, or takes a function, a class instance or a DOM node as a parameter gets a card **"cannot run: <reason>"** | Given. No pretending. Every function ends in exactly one state: ran, cannot run, or not analysed (limit) |
| Relative imports | Fetched at each side's commit. Tries `.ts .tsx .js .jsx .mjs .json` and `/index.*`. Maps `./x.js` to `./x.ts`. A `.d.ts` target is an empty module. `tsconfig.json` `paths` are read at each commit | H4 imports `./expressions.js` from a `.ts` file; H3 uses the alias `@/*` [verified V12] |
| npm imports | `https://cdn.jsdelivr.net/npm/<pkg>@<version>/<subpath>/+esm`. Version = **the lowest version the range in that side's `package.json` allows** (`^4.17.21` → `4.17.21`). The resolved version is shown on screen. Lockfiles are not read (roadmap) | Given: a public ESM CDN. jsDelivr `+esm` returns one self-contained file per import: `date-fns@4.1.0` 74 KB, `lodash-es@4.17.21` 91 KB, no import statements, immutable cache, CORS `*` [verified V8]. The esm.sh entry for `date-fns` is a list of per-file imports [verified V9]. A range sent to a CDN resolves to today's newest version (`lodash-es@^4.17.21` → `4.18.1`) [verified V9]; that would change results between runs |
| Other imports | `node:*` and Node built-ins resolve to a stub that throws "cannot run" on first use. Anything else that does not resolve → "cannot run: import <name>" | Given. A function that never touches the stub still runs |
| Compiler in the browser | `typescript@6.0.3`, parser only (`createSourceFile`), loaded on demand | `typescript@latest` is 7.1.2, a native build shipped as platform binaries [verified V4]. It lists a `./wasm` export, but whether that runs in a browser is [unverified U13]. 6.0.3 is the last plain JavaScript line and has `lib/typescript.js`: 9.1 MB raw, 1.5 MB with brotli [verified V4] |
| Types → input domains | Syntactic. Read parameter type nodes; follow aliases, interfaces and enums in the same file and in relative imports. What does not resolve is `unknown`. No type checker | A checker needs library files and the whole program. Hero parameter types are primitives, `Uint8Array`, or generics that would not resolve anyway (H4: `GroupStage['$group']`) [verified V12]; there the model's proposal carries the load |
| Bundler | `esbuild-wasm@0.28.2`, served from our origin. One bundle per side per source file, as one script with no imports | The browser build contains the plugin resolve and load handlers [verified V5]. `esbuild.wasm` is 14.0 MB raw, 3.1 MB with brotli [verified V5] |
| Generators and shrinking | `fast-check@5.0.1` arbitraries, driven by our own loop through `Arbitrary.generate` and `Arbitrary.shrink`, with a fixed seed | The stock runner stops at the first failure. We need every divergence, grouped, each with a minimal example. Both methods are public [verified V6]. We do not write shrinkers |
| What the model does | Three steps: (1) proposes input generators from our typed catalogue, (2) labels each behaviour group described or unsaid, with the quote it relied on, (3) writes the screen in OpenUI Lang. **It never writes a number or a result** | Given |
| Model | `claude-sonnet-5-5` for all three steps. Steps 1 and 2 return JSON through structured outputs; step 3 streams text. The screen step moves to `claude-haiku-5-5` only if its measured time to first token is over 2 s | $2 in, $10 out per million tokens [verified V13]. Structured outputs are stable and list this model; recursive schemas are rejected, so the generator wire format is a flat list of nodes [verified V13]. Request limits of this model (no forced tool choice, thinking cannot be switched off) are [unverified U7] |
| Live analysis of other PRs | **A small allowance on our server. No visitor key.** 5 uncached PRs per IP per day, 100 per day in total. Cached steps cost nothing | Cost of an uncached PR is about $0.10–0.20: 3 to 8 calls of a few thousand tokens at the verified prices [estimate, not measured, U7]. 100 a day is at most $20. A judge must not need a key to paste a link. A visitor key would either put our prompts in the client bundle or pass the key through our server. The hard stop is a monthly spend limit on the provider account, set by the owner [unverified U9] |
| Cache | Each model step is memoized by a hash of its input: engine version, PR, head SHA, step, payload. Store: Vercel Runtime Cache through `getCache()` | On every plan, no extra account, items up to 2 MB; regional and evictable [verified V14]. The key is the input, so one visitor cannot plant a result for another |
| Gallery | 5 real hero PRs. One static JSON file per hero: the PR snapshot with pinned SHAs and the recorded outputs of the three model steps. The differential runs execute live in the visitor's browser | Given. Zero model calls, zero keys, no `/api` |
| Determinism | Frozen clock, seeded `Math.random`, the seed stored in the plan, each side in its own Worker, arguments cloned per call. Time zone and locale are the visitor's and are printed with the run | A browser cannot freeze the time zone |
| Flag | Produces a comment text and a failing test from a template. The user copies them. Unsaid never writes to GitHub and holds no token with write access | Given |
| Tone | The product says "unsaid", "changed", "not mentioned", "described", "intended". It never says "bug" and never blames the author. Every hero PR is public and shown with its link | Given |
| Routing | One page. State in the query string: `/?pr=owner/repo/123&fn=name`. No router library, no rewrites | Static hosting; links can be shared |
| Hosting | Vercel Hobby: static site plus one function. GitHub Actions deploys on green `main` | Given. Function limit 300 s, request body 4.5 MB, streamed responses allowed [verified V14] |
| Language and ports | English only in repo and UI. Web dev on 5273, server on 8887, never 3000. No secrets in `VITE_*` | Given |

## 3. MVP

MVP = the video scenes + what the judge opens by link. Everything else is in §3.4.

### 3.1 Video (target 1:05)

| # | Time | Scene | All real? |
|---|---|---|---|
| 1 | 0:00–0:03 | GitHub page of `WxboySuper/Graphical-Forecast-Creator#930`, written by an AI coding agent. Title "⚡ Bolt: Regex CSV split optimization". The sentence "no user-facing behavioral changes" is highlighted. The link is copied | Real PR |
| 2 | 0:03–0:07 | Paste into Unsaid. The screen streams in: "1 changed function: `splitCsvLine`". Two tracks, "main" and "PR", run in parallel. A counter runs: "checked 1,200 inputs" | Real run, real count |
| 3 | 0:07–0:11 | The tracks split. Card: "Unsaid: lines with an odd number of quote marks split in a different place". Cell view: input `1200,2" hail,Dallas`; before `1200` · `2 hail,Dallas`; after `1200,2 hail` · `Dallas`. Below it the PR's own sentence, quoted | Real run [unverified U2 until M1] |
| 4 | 0:11–0:15 | Gallery tap: `BUKAZU/React-portal#420`, function `Parse_EN_US`. A different screen: a calendar. 30 February: before "Invalid Date", after "1 Mar 2024" | Real run |
| 5 | 0:15–0:20 | Tap "Flag". A sheet shows the comment text and a failing test, ready to copy. Caption: "Two functions, two screens. Nobody drew either." | Real output |
| 6 | 0:20–0:30 | Verdict line, largest on screen, for `elevate-for-humanity/Elevate-lms#341`: "N behaviour changes: a described, b unsaid" as the run gives it. One group is described, with the quote. Tap "This is intended" on another | Real run |
| 7 | 0:30–0:42 | Live console on `cross-org/image#74`, `adjustBrightness`: the user moves the amount; both versions answer at once: 163 → 164. No model call | Real run |
| 8 | 0:42–0:50 | An honest card on a real PR: "cannot run: reads the file system" (PR picked from the hero research list in M2) | Real |
| 9 | 0:50–1:05 | How it works in three lines: runs in your browser with no network; every number is a real run; the model only picks the screen (OpenUI Lang). Gallery of 5 real PRs. Link | — |

### 3.2 What the judge opens by link

1. **`/`**: one input "Paste a pull request link" and a gallery of 5 hero PRs. Each tile has the repo, the PR title, the author, a link to GitHub and its verdict line.
2. **`/?pr=owner/repo/123`**: the analysis.
   - The verdict line on top.
   - The PR title, author, both commit SHAs, links.
   - One block per function: name, file, signature, its state (ran, cannot run with the reason, not analysed), and the generated screen.
   - Each behaviour group: label (described, unsaid, intended, not checked), the minimal example, more examples, the quote and where it comes from, buttons "This is intended" and "Flag".
   - The live console: inputs for the function's parameters, both outputs side by side.
   - The run footer: inputs checked, seed, frozen time, time zone, resolved package versions, run time.
3. **Flag sheet**: comment text and a failing test for one group; two copy buttons; a note that Unsaid does not post anything.
4. **"How it works"** on `/`: the mechanism in six lines and the honest limits.
5. Live analysis of a PR outside the gallery works while the daily allowance lasts. When it is spent, the page says so and the gallery still works.

### 3.3 Hero PRs in the gallery

All five are merged public PRs by AI coding agents. Divergences are known **by reading the diffs, not by running** [unverified U2]. M1 runs them.

| ID | PR | Function | Expected screen | Known divergence (old → new) | old → new commit | Needs |
|---|---|---|---|---|---|---|
| H1 | `WxboySuper/Graphical-Forecast-Creator#930` | `splitCsvLine(line)` in `src/utils/stormReportCsv.ts` | Cell view | `a,"b,c` → `["a","b,c"]` / `["a,b","c"]`. PR says "no user-facing behavioral changes" | `21b69e6` → `78c235a` | One type import |
| H2 | `cross-org/image#74` | `adjustBrightness(data, amount)` in `src/utils/image_processing.ts` | Before → after table | `[100,100,100,255], 0.25` → `[163,163,163,255]` / `[164,164,164,255]` | `d49c6bd` → `c7efc56` | No imports |
| H3 | `elevate-for-humanity/Elevate-lms#341` | `formatCurrency(amount)` in `lib/payments/payment-plan.ts` | Before → after table or string diff | `416.67` → `"$416.67"` / `"$417"`. The author says "identical output"; a review note in the PR body mentions the default | `087c2c5` → `0099d87` | Re-export through alias `@/lib/format` |
| H4 | `TomNeyland/aggo#22` | `$group(collection, spec)` in `src/modash/aggregation.ts` | Two lists | Groups by an integer field come out in input order instead of ascending | `9e29790` → `6e4f4d6` | npm `lodash-es` ^4.17.21 (old side), relative `.js` imports |
| H5 | `BUKAZU/React-portal#420` | `Parse_EN_US(date_string)` in `src/_lib/date_helper.ts` | Calendar | `"2024-02-30"` → Invalid Date / 1 Mar 2024 | `48d1297` → `e26d7fd` | npm `date-fns` ^4.1.0 (old side) |

Commits, export forms and imports are [verified V10, V12]. Spares: `qapdex-maker/jules-sdk#29` (`parseUnidiff`, old `a18cb1d` → new `e87444a`, relative imports only [verified V10, V12]) and `effect-app/libs#737` (`get`, moved between files; no imports according to the hero research [unverified U2]).

### 3.4 Out of scope / Roadmap

- A GitHub App, a PR check, or any write to GitHub.
- A visitor's own model key.
- Private repos and GitHub Enterprise.
- Class methods, non-exported functions, `.vue` and `.svelte` files, React components.
- Languages other than TypeScript and JavaScript.
- Functions that need stubs for a database, the network or the file system.
- Lockfile-exact dependency versions; a TypeScript type checker in the browser.
- Detecting that a function changes its arguments.
- Permission matrix and state-graph views (no real hero found for them).
- Accounts, history of past analyses, teams.

## 4. The mechanism in one screen

1. **Fetch.** `GET /repos/{o}/{r}/pulls/{n}` gives title, body, `base.sha`, `head.sha`. `GET /repos/{o}/{r}/compare/{base.sha}...{head.sha}` gives the merge base, the changed files and the commit messages. Files are read by path at the merge base (old) and at the head (new).
2. **Find changed functions.** The TypeScript parser reads each changed source file on both sides. It lists exported functions, follows re-exports, pairs old and new by export name, and marks tier 1 or tier 2. It reads parameter types into a small shape tree and collects number and string literals from both bodies. Static signs of I/O or unsupported parameters give "cannot run" at once.
3. **Build two versions.** esbuild-wasm bundles each side from a virtual file system: relative files from the commit, `tsconfig` paths, npm packages from the CDN, Node built-ins as throwing stubs. The output is one script per side that registers the exported functions. Network is used only here, by our code. A build error is a "cannot run: build failed" card.
4. **Derive input domains.** For each parameter, code builds generators from the type shape and from the literals: for a number `n` in the code it adds `n−1`, `n`, `n+1`; string literals become tokens. Then the model proposes more generators from the typed catalogue: token strings (odd counts of quotes), amounts with fractions, templates for impossible dates, records with integer-like keys, empty and single-element collections, null and undefined. Code validates and bounds every proposal. The plan has a seed.
5. **Differential run.** Both bundles load in the sandbox, each in its own Worker, with a frozen clock and a seeded `Math.random`. The same inputs go to both sides in batches. Each call ends as returned value, thrown error, timeout or blocked (the code reached for the network, the DOM or a Node built-in). A side that answers differently to the same input twice is "cannot run: hidden state". Outputs are encoded to a canonical form and compared.
6. **Shrink and group.** Each divergence gets a signature: the kind of change (now throws, order changed, number changed, text changed, …) and the place in the output where the two first differ. Divergences with the same signature form one behaviour group. The group's first example is shrunk to a minimal input that keeps the signature. Code also finds input properties that hold for the whole group ("odd count of `"`", "not an integer", "not a real date").
7. **Described or unsaid.** The model gets the PR title, body and commit messages and each group with its minimal example. It answers per group: described or unsaid, whether the text mentions or denies the change, and the quote. Code checks that the quote is an exact substring of the PR text; "described" without a valid quote becomes "unsaid" with no quote.
8. **Screen.** The model writes one OpenUI Lang program per function. It chooses views and controls from our library and passes only ids. Code lints the program: known ids only, no number literals, no digits in text. Views fetch their data by id through `Query` tools. A program that fails lint twice is replaced by a default screen built by code.
9. **Verdict.** Code counts the groups by label and writes the line.

## 5. Acceptance scenarios

Levels:
- **U** = `vitest`. Engine tests use only our own fixture functions through an in-process executor.
- **L** = Playwright (Chromium) against local web + server.
- **P** = Playwright against the production URL, started by hand from a developer machine.
- Hero specs are tagged `@hero`. They run at L and P only. CI runs U and the L specs that use our fixture PR; it never runs `@hero`, so no PR code runs in CI.

| ID | Given / When / Then | Level |
|---|---|---|
| AC-01 | **Link.** Given `https://github.com/o/r/pull/12`, with or without `/files`. When pasted. Then the page moves to `/?pr=o/r/12`. Any other text shows "This is not a pull request link" and no request is sent | U, L |
| AC-02 | **Snapshot.** Given a PR whose base branch moved after the fork. When the snapshot loads. Then old = the merge base from `compare`, new = `head.sha`, and exactly 2 GitHub API requests were made | U (recorded JSON), L `@hero` (H1: old `21b69e6`) |
| AC-03 | **H1 reproduces.** Given the gallery tile H1. When the run ends. Then a group exists whose minimal example, run on both sides, gives old `["a","b,c"]`-style and new `["a,b","c"]`-style output for an input with an odd count of `"`; the cell view shows both; the label is "unsaid" with the quote "no user-facing behavioral changes" | L `@hero`, P |
| AC-04 | **H2 reproduces.** `adjustBrightness`: a group with kind "number changed" whose example differs by 1 in the colour channels (163 → 164 for `[100,100,100,255], 0.25` in the console) | L `@hero`, P |
| AC-05 | **H3 reproduces.** `formatCurrency` through the re-export and the `@/` alias: `416.67` gives `"$416.67"` before and `"$417"` after. The label and quote are shown as the model returned them, with the quote's source | L `@hero`, P |
| AC-06 | **H4 reproduces.** `$group` with npm `lodash-es@4.17.21` on the old side: for records with an integer key the two lists hold the same items in a different order; kind "order changed". The footer shows the resolved version | L `@hero`, P |
| AC-07 | **H5 reproduces.** `Parse_EN_US` with npm `date-fns@4.1.0` on the old side: `"2024-02-30"` gives Invalid Date before and 1 Mar 2024 after; the calendar marks the day | L `@hero`, P |
| AC-08 | **Cannot run, honestly.** Given fixture functions that (a) read a file through `node:fs`, (b) call `document.querySelector`, (c) take a callback, (d) keep a counter in module state. When analysed. Then each has a card "cannot run" with its own reason, no group, and is not counted in the verdict. The page still shows the other functions | U, L |
| AC-09 | **No network in the sandbox.** Given fixture functions that call `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon`, `importScripts(url)` and a dynamic `import(url)`. When they run. Then each call is cut off, the card says "cannot run: network (<api>)", and the Playwright network log holds zero requests from the sandbox frame and its Workers | L |
| AC-10 | **Runaway code.** Given a fixture function that loops forever for one input. Then that call ends as "timeout" within the call limit, the Worker is replaced, the other inputs still run, and the page stays responsive | U (fake executor), L |
| AC-11 | **Determinism.** Given any gallery hero or fixture PR. When the analysis runs twice in the same browser. Then group ids, minimal examples, counts and the verdict are identical. A fixture that returns `Date.now()` and `Math.random()` gives the same values on both runs and on both sides | U, L |
| AC-12 | **Shrinking.** Given a fixture pair that differs only when a string holds an odd count of `"`. Then the minimal example is a string of length 1. Given a pair that differs for integers above 100, the minimal example is 101 | U |
| AC-13 | **Grouping.** Given a fixture pair with two unrelated changes (rounding, and a throw on an empty array). Then there are exactly two groups with different kinds and the right counts | U |
| AC-14 | **Targeted inputs.** Given a fixture pair that differs only for an impossible date string, and another only for a fraction ≥ .5. With code-derived generators plus the recorded model proposal, each is found within the default run budget | U |
| AC-15 | **Quote check.** Given a model answer whose quote is not an exact substring of the title, body or commit messages. Then the label is stored as "unsaid" with no quote. Given a valid quote, the UI shows it with its source | U |
| AC-16 | **Only real numbers.** Given a model screen with a number literal, a digit inside text, or an unknown id. Then lint rejects it; after the second rejection the default screen is used. On the hero pages every number inside a view equals a value from the run report or the PR text | U (lint), L (DOM check) |
| AC-17 | **Screens differ by function.** Across the five gallery heroes the primary view is: H1 cell view, H2 before → after table, H4 two lists, H5 calendar, H3 table or string diff. At least four distinct views are used | L `@hero` |
| AC-18 | **Live console.** Given a function that ran. When the user changes an input. Then both outputs update from a new sandbox run within 300 ms, and no request goes to `/api` | L |
| AC-19 | **Flag.** Given a group. When the user taps "Flag". Then the sheet holds a comment text with the minimal input, both outputs and the PR link, and a test whose expected value is the old output. Running that expectation in the sandbox passes on old and fails on new. Nothing is sent to GitHub | U, L |
| AC-20 | **Gallery without the server.** Given every `/api/*` request blocked. When a visitor opens `/` and a hero tile. Then the full analysis renders: verdict, labels, quotes, screens, live console | L, P |
| AC-21 | **No key in the client.** The built `web/dist` holds no `sk-ant-`, no `ANTHROPIC`, no `GITHUB_TOKEN`, and no `VITE_*` name with KEY, TOKEN or SECRET | U (script), P |
| AC-22 | **Allowance and cache.** A repeated step with the same input returns `cached: true` and does not call the model. The sixth uncached PR from one IP in a day gets `allowance-spent`, and the page says so | U, L (stub model) |
| AC-23 | **Rate limit.** Given `api.github.com` answering 403 with `x-ratelimit-remaining: 0`. Then the browser retries through `/api/github/*` and the analysis continues. The proxy refuses any path other than the two GET shapes | U, L (mocked) |
| AC-24 | **Nothing found.** Given a fixture PR whose two versions always agree. Then the line is "No behaviour change found on N inputs", with the real N | U, L |
| AC-25 | **Live path.** On production, a PR outside the gallery is pasted; the three model steps run; the page reaches a verdict | P (by hand, at M2 and M3) |
| AC-26 | **Quality.** `/` and an analysis page have no serious or critical axe violations at 390, 768 and 1440 px. Nothing is clipped. Every action works from the keyboard | L |
| AC-27 | **Speed.** With 4× CPU throttling, a gallery hero reaches its verdict in under 20 s on a warm cache | L `@hero` [unverified U10] |

## 6. Milestones

Times are UTC. Four developers, one per stream (§7). A gate is passed when its demo runs as described.

| Milestone | Window | A engine | B build + sandbox | C model + server + pipeline | D interface | Gate |
|---|---|---|---|---|---|---|
| **M0 kill-switch** | Sat 19.12 10:30 → 16:00 | Interface files; value codec; differential run without shrinking, on fixtures | Fetch H1 from a hard-coded reference; build both sides with esbuild-wasm; sandbox frame + Workers; the network probe of AC-09 | Repo skeleton, every `package.json`, `scripts/verify`, CI, deploy to Vercel, `/api/health`; `packages/api` and `packages/screen` v0 | App shell, style tokens, cell view and table on fixture data, the verdict line | **One hero end to end**: a bare local page takes the hard-coded H1 reference, fetches, builds, runs in the sandbox, and prints an input with old and new outputs that differ. `fetch` from inside the sandbox is blocked. Interface files are merged by 12:00 |
| **M1 engine on heroes** | Sat 16:00 → 22:00 | Discovery for all export forms and both tiers; domains from types and literals; shrink; group; AC-12–14 | Resolver: relative, `.js` → `.ts`, `tsconfig` paths, npm from the CDN, Node stubs; timeouts; hero specs AC-03–07 | The three model steps against the real API with validation, quote check and lint; memo cache; allowance | Calendar, two lists, string diff, tree, live console, "cannot run" card; renderer wired to tools on fixtures | **At least 3 of 5 heroes reproduce** in local Playwright. Plans written by hand are allowed at this gate. Fewer than 3 → §9 |
| **M2 full path** | Sat 22:00 → Sun 20.12 06:00 | Group properties; hidden-state probe; run budget; help B with heroes | Any PR through `/?pr=`; proxy fallback; progress events; AC-27 measured | Pipeline and store; gallery recorder; 5 gallery files; production with the key; AC-25 once | Landing and gallery; analysis page with streamed screens; flag sheet; "intended" tap | On production: a hero opens with `/api` blocked (AC-20), and one PR outside the gallery reaches a verdict (AC-25) |
| **M3 polish** | Sun 06:00 → 18:00 (code freeze 18:00) | Fixes; unit suite green | Fixes; hero specs green at L and P | README, honest limits, `.env.example`, licence; all model fallbacks | Style per §11; three widths and axe (AC-26); empty and error states; shot list frozen at 14:00 | Full judge path on production; `scripts/verify` green; every AC green at its level |
| **Last block: no milestone** | Sun 18:00 → Mon 21.12 04:00 | Live run on production. Record the video, edit it, write the form texts, put the links in the README, submit. Re-check the live URL and the repo after submitting. Only fixes for a broken demo path | | | | Submitted by 04:00 |

External blockers, all on the owner, hard date **Sat 19.12 14:00 UTC**: the model API key in Vercel env and in a local `.env`; the Vercel project and the `VERCEL_TOKEN` secret in GitHub; an optional GitHub token with public read only for the proxy.

**Kill rule.** If the M0 gate is not passed by Sat 19.12 16:00 UTC, the build stops unless the owner decides otherwise.
**22:00 rule.** If fewer than 3 of the 5 heroes reproduce by Sat 19.12 22:00 UTC, cuts 1, 2 and 3 of §9 are applied in that order until 3 gallery heroes reproduce.

## 7. Work streams

Four streams. A developer edits only the paths of their stream. A change in another stream's path goes through that stream's owner.

| Stream | Owns | Size |
|---|---|---|
| **A Engine** (pure core) | `packages/core/**`, `packages/codec/**` | 18 h |
| **B Build and sandbox** | `web/src/github/**`, `web/src/bundle/**`, `web/src/sandbox/**`, `web/sandbox/**`, `e2e/engine/**`, `e2e/fixtures/**` | 20 h |
| **C Model, server, pipeline** | `server/**`, `api/**`, `packages/api/**`, `packages/screen/**`, `web/src/pipeline/**`, `web/public/gallery/**`, `scripts/**`, `docs/**`, root files, `.github/**`, every `package.json` and `tsconfig` | 17 h |
| **D Interface** | `web/src/views/**`, `web/src/screens/**`, `web/src/flag/**`, `web/src/styles/**`, `web/src/main.tsx`, `web/index.html`, `web/vite.config.ts`, `e2e/ui/**`, the video | 18 h |

Rules:
- C creates every `package.json` in M0 with the full dependency list from ARCHITECTURE.md. Later dependency changes go through C.
- The interface files below are written and merged first, by Sat 19.12 12:00 UTC. Their outlines are in ARCHITECTURE.md.
- A stream whose neighbour is not ready codes against the interface file and a fixture, never against a guess.

| Interface file | Writer | Used by |
|---|---|---|
| `packages/codec/src/index.ts` | A | core, sandbox runtime, views |
| `packages/core/src/pr.ts`, `functions.ts`, `inputs.ts`, `run.ts` | A | B, C, D |
| `packages/api/src/index.ts` | C | pipeline, server, gallery files |
| `packages/screen/src/index.ts` | C | server (prompt, lint), views (D) |
| `web/src/github/index.ts`, `web/src/bundle/index.ts`, `web/src/sandbox/index.ts` | B | pipeline (C) |
| `web/src/pipeline/index.ts` | C | screens (D) |

## 8. Invariants

Each one has a machine check in `scripts/verify` or in e2e.

| ID | Invariant | Check |
|---|---|---|
| INV-1 | **PR code runs only in the browser sandbox.** Not in Node, not on the server, not in CI | grep: no `eval(`, `new Function`, `node:vm`, or `import()` of fetched text outside `web/sandbox/`; dependency rule: `server/`, `scripts/`, `packages/*` never import `web/src/bundle` or `web/src/sandbox`; the CI workflow contains `--grep-invert @hero` |
| INV-2 | **The sandbox has no network.** Its policy has `default-src 'none'` and no `connect-src` | unit test on the frame document the host builds; the frame's startup probe; AC-09 in Chromium, Firefox and WebKit |
| INV-3 | **The core is pure.** `packages/core` and `packages/codec` use no network, no DOM, no Node built-ins | dependency-cruiser rules; lint rule that bans `fetch`, `document`, `window`, `XMLHttpRequest`, `process` there |
| INV-4 | **Every number on screen comes from a real run.** Model text is limited to labels with no digits; views get ids only | screen lint in server and pipeline (AC-16); DOM check in hero specs |
| INV-5 | **A quote is an exact substring of the PR text** | unit test on the label validator (AC-15) |
| INV-6 | **No writes to GitHub.** The browser and the proxy send only GET to GitHub hosts; the proxy allows two path shapes | grep for GitHub hosts with a method other than GET; unit test on the allow-list (AC-23) |
| INV-7 | **No key in the repo, in `VITE_*`, or in the client bundle.** Keys live only in server env | AC-21 scan; secret-pattern grep over tracked files |
| INV-8 | **The gallery makes no model call and needs no `/api`** | AC-20 |
| INV-9 | **A run is repeatable.** Frozen clock, seeded random, seed in the plan, exact package versions | AC-11; unit test: the npm resolver never emits a range |
| INV-10 | **No function is dropped silently.** Functions found = ran + cannot run + not analysed | unit test on the pipeline reducer; assertion in hero specs |
| INV-11 | **Tone.** UI strings never contain "bug", "broken", "wrong", "fault" or "blame" | grep over `web/src` and `packages/screen` |
| INV-12 | **Spend is capped.** Per-IP and global daily limits are enforced before every model call | unit tests on the allowance; AC-22 |
| INV-13 | **Fixtures stay in tests.** Files under `**/fixtures/` are not imported by production code | dependency-cruiser rule |
| INV-14 | **Port 3000 is not used. English only** | grep for `3000` in config; commit-message check |

## 9. Cut plan, in order

| # | If… (deadline UTC) | Then | We lose |
|---|---|---|---|
| 0 | M0 gate not passed by Sat 19.12 16:00 | **Stop the build**, unless the owner decides otherwise | The entry |
| 1 | Fewer than 3 heroes by Sat 22:00 | **Model-proposed generators off for the gallery.** Gallery plans are written by hand and the tile says "inputs chosen by us". Live PRs use code-derived generators only | The claim that the model finds the inputs |
| 2 | Still fewer than 3 | **npm imports off.** A function that imports a package gets "cannot run: imports <pkg>". H4 and H5 leave the gallery; the spares `parseUnidiff` and `get` come in | The calendar and two-lists heroes; the gallery shows fewer view kinds |
| 3 | Still fewer than 3 | **Path aliases and re-exports off.** H3 leaves the gallery. The gallery is whatever reproduces | The prices hero |
| 4 | Fewer than 2 heroes reproduce by Sun 20.12 02:00 | **Stop the build** | The entry |
| 5 | No stable shrinking by Sun 06:00 | Show the first found example, marked "not minimal" | Clean minimal inputs |
| 6 | Arbitrary PRs fail too often by Sun 06:00 (fewer than 3 of 10 test PRs reach a verdict) | Live analysis accepts only functions whose file has no value imports; everything else is "cannot run" | Breadth of the live link |
| 7 | `Query`-bound console not solid by Sun 10:00 | Views read results by id from the store through props; the console is cut | The live console scene |
| 8 | Flag test not verified in the sandbox by Sun 12:00 | Flag gives the comment text only | The failing test |
| 9 | Model screens fail lint too often by Sun 14:00 (more than 1 in 5) | A fixed map from change kind and parameter types to a view; the README says so | Most of "interface fit". Last resort |
| 10 | Production not stable by Sun 18:00 | Video and local run only | The live-link bonus |

## 10. Risks

| Risk | What we do |
|---|---|
| **Bundling arbitrary repo code in the browser fails**: unusual import forms, generated code, build-time transforms, huge graphs | Scope is exported functions with plain inputs. Limits: 60 files and 2 MB per side. Every build error becomes an honest card with the first error line. The gallery is the guaranteed path. Cuts 2, 3 and 6 narrow the scope. Whether esbuild skips unused type-only imports before resolving them is [unverified U4]; the resolver also maps a missing `.d.ts`-only module to an empty one |
| **CDN is down or blocks a visitor** (jsDelivr, raw.githubusercontent) | Two hosts for repo files, tried in order. For npm: jsDelivr, then esm.sh as a second resolver. Exact versions are immutable and cached by the browser. A failed fetch gives "cannot run: could not load <url>". Limits of these hosts are [unverified U6]. `+esm` for packages that ship only CommonJS is [unverified U5] |
| **GitHub API limit without a token**: 60 requests an hour per IP [verified V10] | 2 API requests per PR; file contents do not use the API. The gallery uses none. On 403 or 429 the browser goes through our proxy, which can hold a read-only token (5,000 an hour [verified V10]) |
| **Run time on a mid-range laptop** | Compiler and bundler load on demand and are cached. Defaults: 2,000 inputs per function, 200 ms per call, 8 s per function, 60 s per PR, at most 12 functions run. Progress is shown from the first batch. AC-27 measures it with CPU throttling. If it fails, the input count drops and the page shows the real count |
| **False "unsaid" labels** | "Described" needs a quote that code can find in the PR text; the quote and its source are always shown, so the user judges. A denial ("no behaviour change") is shown as the PR's own words. The tap "This is intended" moves a group out of "unsaid". The words are "not mentioned", never a judgement of the author |
| **False behaviour changes** from hidden state, time, randomness, locale | Frozen clock and seeded random; the same-input-twice probe turns unstable functions into "cannot run: hidden state". Time zone and locale are printed. Dependency versions are exact |
| **A judge pastes a PR we cannot run** | Each function gets a clear reason, and the page offers the gallery one tap away. Texts for private repo, not found, no source files changed, no exported functions, too large. The video shows such a card on purpose |
| **The sandbox does not hold**: a Blob Worker may not start in an opaque-origin frame [unverified U3] | M0 tests it in Chromium, Firefox and WebKit. Plan B (§2). If neither blocks the network in AC-09 by M1, there is no public link: we do not host a page that runs third-party code with network access |
| **Abuse of the visitor's browser** by PR code | Call and function time limits, Worker termination, no network, no storage, no DOM. The code can only use CPU for a few seconds in the visitor's own tab |
| **Prompt injection** through the PR text or code | Model output is bound three ways: generators are validated against the catalogue and size-limited, labels are an enum plus a checked quote, screens pass lint. The worst case is a flipped label, and the quote next to it shows why |
| **Model slow, declines, or returns nonsense** | Each step has a timeout and one retry. A failed step degrades: no proposals → code-derived inputs; no labels → "not checked"; no screen → default screen. Latency and cost per step are [unverified U7] |
| **Cost runs away** | Memoized steps, per-IP and global daily caps, size caps on every request (6 functions, 200 lines per side, 6,000 characters of PR text), a provider-side monthly limit |
| **A hero does not behave as read** | Seven candidates for five tiles. The gallery holds only heroes that reproduce in M1. A hero whose label comes out "described" stays, shown as described |
| **OpenUI `Query` tools behave differently from the types** [unverified U8] | D wires one view to a tool on fixtures in M0. Cut 7 is the fallback |
| **Four streams, about 73 hours of work, 31 hours to code freeze** | Interfaces first; fixtures on both sides of every interface; the cut plan has dates; the last 10 hours hold no feature work |

## 11. Front end

- **Dark theme.** Neutrals tinted slightly toward the accent. **One accent colour**: amber, used only for "unsaid" and for the point of divergence. Green and grey only as status colours for "described" and "intended".
- **Motif: two tracks.** Two thin parallel lines, "main" and "PR", run left to right. They stay together while outputs agree and split at the point of divergence. Used in three places: the logo, the progress bar during a run (a fork appears each time a new group is found), and a small glyph on each group card.
- **The verdict line is the largest thing on the screen.** Numbers in Geist Mono. The count of "unsaid" is in the accent colour.
- **Type and icons.** Geist and Geist Mono through `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` (the `geist` package needs Next as a peer [verified V3]). Icons from `lucide-react`.
- **Motion in plain CSS**: the tracks, the counter, cards that slide in as the screen streams. `prefers-reduced-motion` turns them off.
- **Every view shows before and after side by side**, in the same order (main left, PR right), with the changed part marked by shape as well as colour.
- **Values are shown exactly.** Strings keep their quotes and escapes; `undefined`, `null`, `NaN`, `-0` and Invalid Date have their own marks. Long values wrap or scroll inside their own box; nothing is clipped by a card edge.
- **The user taps.** Buttons for "This is intended", "Flag", "Load this input", gallery tiles. The only text fields are the PR link and the console inputs.
- **Honest states**: loading the compiler, building, running (with the real count), cannot run, allowance spent, nothing found. No spinner without a label.
- **Three widths**: 390, 768, 1440. On 390 the two outputs stack, main above PR.

## Appendix A. Verified versions and endpoints (19.12)

All requests were read-only, with `User-Agent: generic-client`, except `gh api` reads of public repos.

**Verified**

- **V1 Contest.** `GET https://www.burnthechat.com/api/campaign` → `submissionsCloseAt: 2026-12-21T07:59:00Z`, `votingCloseAt: 2026-12-22T07:59:00Z`, track `application` "Slow Burn", judging "Usefulness, interface fit and UX polish".
- **V2 Volume.** `gh api -X GET search/issues -f q='is:pr is:merged author:app/copilot-swe-agent language:TypeScript' --jq .total_count` → 342275.
- **V3 npm, `GET https://registry.npmjs.org/<pkg>/latest`.** `@openuidev/react-lang` 1.3.1 · `@openuidev/lang-core` 1.3.1 · `esbuild-wasm` 0.28.2 · `fast-check` 5.0.1 (needs `pure-rand` ^8, Node ≥ 22.12) · `pure-rand` 8.4.2 · `vite` 8.4.4 · `@vitejs/plugin-react` 6.3.1 · `react` and `react-dom` 19.3.1 · `zod` 4.6.7 · `vitest` 5.1.2 · `@playwright/test` 1.66.1 · `@axe-core/playwright` 4.14.1 · `lucide-react` 1.94.0 · `@fontsource-variable/geist` 5.3.1 · `@fontsource-variable/geist-mono` 5.3.1 · `geist` 1.10.0 (peer `next`) · `@anthropic-ai/sdk` 1.23.0 · `@vercel/functions` 4.0.5 · `dependency-cruiser` 18.9.1 · `vercel` 69.5.1.
- **V4 TypeScript.** `GET https://registry.npmjs.org/typescript` → `latest` 7.1.2; its dependencies are `@typescript/typescript-<platform>` packages, its `exports` entry `.` points to `./lib/version.cjs`, and the other entries include `./ast`, `./sync`, `./async` and `./wasm`. Stable 6.x: 6.0.2, 6.0.3. `GET https://data.jsdelivr.com/v1/packages/npm/typescript@6.0.3?structure=flat` → `/lib/typescript.js` 9,144,216 bytes. `HEAD https://cdn.jsdelivr.net/npm/typescript@6.0.3/lib/typescript.js` with `Accept-Encoding: br` → 1,531,825 bytes, CORS `*`.
- **V5 esbuild-wasm 0.28.2.** `GET https://data.jsdelivr.com/v1/packages/npm/esbuild-wasm@0.28.2?structure=flat` → `esbuild.wasm` 13,978,850 bytes, `esm/browser.js` 130,231 bytes. `HEAD …/esbuild.wasm` with brotli → 3,063,452 bytes. `esm/browser.js` contains the `on-resolve` and `on-load` plugin handlers (read, not run). `https://esbuild.github.io/api/`: in the browser call `esbuild.initialize({ wasmURL })`; it runs in a Web Worker unless `worker: false`; there is no synchronous API.
- **V6 fast-check 5.0.1.** `GET https://cdn.jsdelivr.net/npm/fast-check@5.0.1/lib/fast-check.d.ts` → `class Random { constructor(sourceRng: JumpableRandomGenerator) }`, `class Value<T>`, `abstract class Arbitrary<T> { generate(mrng: Random, biasFactor: number | undefined): Value<T>; canShrinkWithoutContext(value: unknown): value is T; shrink(value: T, context: unknown | undefined): IteratorObject<Value<T>> }`.
- **V7 OpenUI.** Versions in V3. API read in the type files and prompt text of an installed copy of 1.3.0. `react-lang` exports `createLibrary`, `defineComponent`, `Renderer`, `createParser`, `useTriggerAction`, `useIsStreaming`. `Renderer` props: `response`, `library`, `isStreaming`, `onAction`, `onError`, `toolProvider` ("Tool provider for Query()/Mutation() calls": a map `{ tool_name: async (args) => result }` or an MCP client). `lang-core` exports `createLibrary`, `defineComponent`, `createParser`, `createStreamingParser`, `generatePrompt`, `validate`; a library has `prompt()`. The generated prompt documents `Query("tool", {args}, {defaults}, refreshInterval?)`, `Mutation("tool", {args})`, `$name = default`, `Action([@Run(ref), @Reset($name)])`, `@ToAssistant`, `@OpenUrl`. `https://www.openui.com/docs/openui-lang/syntax`: `root` is the entry point, arguments are positional in zod key order, forward references are allowed. `lang-core` ships a `postinstall.cjs`; we block install scripts for it.
- **V8 jsDelivr npm.** `GET https://cdn.jsdelivr.net/npm/date-fns@4.1.0/+esm` → 73,656 bytes, no import statements, `cache-control: … immutable`, CORS `*`, `x-jsd-version: 4.1.0`. `…/lodash-es@4.17.21/+esm` → 90,704 bytes, no imports. `…/date-fns@4.1.0/parse/+esm` → 30,665 bytes. `…/dayjs@1.11.13/+esm` → 7,447 bytes.
- **V9 esm.sh.** `GET https://esm.sh/lodash-es@^4.17.21` → header `x-esm-path: /lodash-es@4.18.1/…`. `GET https://esm.sh/date-fns@^4.1.0` → resolves to 4.4.0 (`x-esm-path: /date-fns@4.4.0/…`); the module is a list of about 300 imports of separate files, and `?bundle` and `?standalone` did not inline them. CORS `*`.
- **V10 GitHub REST.**
  - `curl -sI https://api.github.com/rate_limit` without a token → `x-ratelimit-limit: 60`, `access-control-allow-origin: *`, and the `X-RateLimit-*` headers are exposed to scripts.
  - `https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api`: 60 requests an hour for unauthenticated requests, by IP; 5,000 an hour with a personal token; over the limit → 403 or 429 with `x-ratelimit-remaining: 0`.
  - `GET /repos/{owner}/{repo}/pulls/{pull_number}` → `title`, `body`, `base.sha`, `head.sha`, `merged`, `user` (`gh api repos/WxboySuper/Graphical-Forecast-Creator/pulls/930`).
  - `GET /repos/{owner}/{repo}/compare/{base}...{head}` → `merge_base_commit`, `files[]` (up to 300), `commits[]` (up to 250 without paging), `status`, `behind_by` (`https://docs.github.com/en/rest/commits/commits#compare-two-commits`, and `gh api repos/WxboySuper/Graphical-Forecast-Creator/compare/<base.sha>...<head.sha>` with the two full SHAs from the PR object).
  - `GET /repos/{owner}/{repo}/pulls/{pull_number}/files`, `…/commits`, and `GET /repos/{owner}/{repo}/contents/{path}?ref={sha}` answer for H1 (not used in the main path).
  - Merge bases read with `compare`: H1 `21b69e6` (`base.sha` is `dfe2bd0`, `behind_by` 30), H2 `d49c6bd`, H3 `087c2c5`, H4 `9e29790`, H5 `48d1297`, `jules-sdk#29` `a18cb1d` (`base.sha` is `33539fe`). Heads: `78c235a`, `c7efc56`, `0099d87`, `6e4f4d6`, `e26d7fd`, `e87444a`.
- **V11 File hosts.** `GET https://raw.githubusercontent.com/{owner}/{repo}/{sha}/{path}` → 200, CORS `*`, `cache-control: max-age=300`. `GET https://cdn.jsdelivr.net/gh/{owner}/{repo}@{sha}/{path}` → 200, CORS `*`, immutable; bytes identical to raw for H1 at the head commit.
- **V12 Hero files, read at both commits through V11 (not run).**
  - H1: `export const splitCsvLine = (line: string): string[] =>` on both sides; one `import type`.
  - H2: `export function adjustBrightness(` on both sides; the module has no imports.
  - H3: old `export function formatCurrency(amount: number): string`; new `export { formatCurrency, formatDate } from '@/lib/format'`; `lib/format.ts` has no imports; `tsconfig.json` has `baseUrl: "."` and a `paths` entry `@/*`.
  - H4: `function $group<T extends Document = Document>(collection: Collection<T>, specifications: GroupStage['$group'] = …)`, exported in an `export { … }` list. Old imports `lodash-es` and four relative `.js` paths; new imports `./util.js`. Old `package.json`: `"lodash-es": "^4.17.21"`.
  - H5: `function Parse_EN_US(date_string: string)`, exported in an `export { … }` list. Old imports `date-fns`, `date-fns/locale/en-GB` and `../types`, and calls `parse(date_string, 'yyyy-MM-dd', new Date())`. Old `package.json`: `"date-fns": "^4.1.0"`.
  - Spare `jules-sdk#29`: `export function parseUnidiff(patch?: string | null): ParsedFile[]` on both sides; relative imports only.
- **V13 Model.** `https://platform.claude.com/docs/en/about-claude/pricing`: Claude Sonnet 5.5 $2 / MTok input, $10 / MTok output, cache hits $0.10 / MTok; Claude Haiku 5.5 $0.10 / $0.50 for prompts up to 100,000 tokens. `https://platform.claude.com/docs/en/build-with-claude/structured-outputs`: stable; `output_config.format` with `type: "json_schema"`; supported models include `claude-sonnet-5-5` and `claude-haiku-5-5`; works with streaming; parse the JSON only when the stop reason is `end_turn`; TypeScript helper `zodOutputFormat` with `client.messages.parse`. `…/structured-outputs/schema-rules`: recursive schemas return 400; `minimum`, `maximum` and `minLength` are not supported; `minItems` only 0 or 1; `additionalProperties` must be `false`; at most 24 optional parameters and 16 union-typed parameters; objects with unknown keys must be arrays of key and value.
- **V14 Vercel.** `https://vercel.com/docs/functions/limitations`: Hobby maximum duration 300 s, memory 2 GB, request body 4.5 MB, response 4.5 MB except streamed responses. `https://vercel.com/docs/runtime-cache`: on all plans; `getCache()` from `@vercel/functions` with `get` and `set(key, value, { ttl, tags })`; item size 2 MB; regional; least-recently-used eviction; Hobby includes 1M read units and 200K write units a month and shares one cache across the team's projects. `https://vercel.com/docs/functions/runtimes/node-js/node-js-versions`: Node 26.x (default), 24.x, 22.x.
- **V15 Browser security.** `https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy`: Workers are in general not governed by the policy of the document that created them; the policy for a Worker comes from the response header of its script; the exception is a Worker whose script URL has scheme `data` or `blob`, which inherits the policy of its creator. The `sandbox` directive works like the iframe attribute. `https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe`: without `allow-same-origin` the resource "is treated as being from a special origin that always fails the same-origin policy"; `allow-scripts` together with `allow-same-origin` on a same-origin document is strongly discouraged.

**Unverified**

- **U1** Contest rules beyond V1 (one-minute video, repo link, public post that tags OpenUI, live link optional, "OpenUI must do real work"): from our notes of 16.12, source `burnthechat.com`; not re-read today.
- **U2** Every hero divergence: known by reading the diffs. Nothing was run. The exact wording of the quotes in the PR bodies was not re-read today. M1 runs all five in the browser.
- **U3** A Worker made from a Blob inside a sandboxed frame without `allow-same-origin`, and a hash-allowed inline script there, in Chromium, Firefox and WebKit. That `default-src 'none'` with no `connect-src` blocks every network API inside such a Worker. What `'self'` matches in an opaque origin. Whether such a frame gets its own process. M0 check and AC-09.
- **U4** That esbuild drops unused imports of a TypeScript file before trying to resolve them. Build time of esbuild-wasm on a 1,000-line module. Plugin use in the browser is read in the bundle (V5) but not run.
- **U5** jsDelivr `+esm` for CommonJS-only packages and for packages that import Node built-ins.
- **U6** Rate limits of `raw.githubusercontent.com` and of jsDelivr for repo files.
- **U7** Request rules of `claude-sonnet-5-5` taken from SDK reference notes, not from a call today: forced tool choice is rejected, thinking cannot be switched off, a response can end with stop reason `refusal`, effort levels `low` to `max`. Latency, token counts and cost of our three steps are estimates until M1.
- **U8** Runtime behaviour of `Query`, `Mutation` and `$state` in `@openuidev/react-lang` 1.3.1 with our library. The types and prompt text were read in 1.3.0 only.
- **U9** How often Vercel Runtime Cache evicts in practice. The provider's monthly spend limit setting.
- **U10** Run time on a mid-range laptop (AC-27).
- **U11** Library behaviour the hero stories rest on: lodash `groupBy` key order, date-fns `parse` validation, `Intl.NumberFormat` rounding, typed-array truncation.
- **U12** Whether a visitor's network blocks jsDelivr or raw.githubusercontent.
- **U13** Whether TypeScript 7.x can run in a browser through its `./wasm` export. We do not depend on it.
