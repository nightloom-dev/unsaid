# Unsaid — hero PR candidates

Date: 2026-12-19. Method: GitHub search API and PR diffs through `gh api`. Read only.
**Every divergence below is "by reading, not executed".** Nothing was cloned, installed or run.

## 1. Verdict

- **13 candidates found. 8 have a high-confidence behaviour change that the PR text does not mention (5 of them explicitly deny it).** 1 more is high-confidence but contested (author denies it, a review bot's note inside the PR body mentions it). 4 are weaker.
- **Variety is enough for 4–5 different screens: parser, dates (calendar), prices (before → after table), sorting (two lists), numeric / formatter (digit diff).** No real hero was found for the permission matrix (role × action) or the state-machine graph. Those two need a self-made demo PR or must be dropped.
- **Author queries that work:** `author:app/copilot-swe-agent` (342,259 merged TypeScript PRs), `author:devin-ai-integration[bot]` (94,530), `author:app/google-labs-jules` (60,236), `author:app/claude` (32,638), `author:app/cursor` (15,747). `app/chatgpt-codex-connector` returns 0. `app/openhands-agent` is rejected (422). About 1,500 titles scanned, about 60 PRs triaged, about 35 diffs read, 13 with a divergence.

Where the heroes come from:
- Jules "⚡ Bolt" performance PRs (rewrite of a loop or parser, "no regressions").
- Copilot "replace library X with native code" PRs (lodash, date-fns, fecha).
- Devin "consolidate duplicated utilities" PRs (the copies were not identical).
- Mechanical lint-rule refactors (the `epam/ketcher` Sonar series) were almost always behaviour-preserving. Poor source.

## 2. Candidates, best first

Ranking = confidence × how easily the function runs standalone × demo value.

| # | Repo and PR | Agent | Title | PR's claim about behaviour | Changed function | Screen | Imports needed | Input where old ≠ new | Confidence |
|---|---|---|---|---|---|---|---|---|---|
| 1 | [WxboySuper/Graphical-Forecast-Creator#930](https://github.com/WxboySuper/Graphical-Forecast-Creator/pull/930) | Jules | ⚡ Bolt: Regex CSV split optimization | "Performance optimization with no user-facing behavioral changes", "guaranteeing no regressions" | `src/utils/stormReportCsv.ts` → `splitCsvLine(line)` (exported) | Parser | None (one `import type`) | `a,"b,c` → old `["a","b,c"]`, new `["a,b","c"]`. Any line with an odd number of `"`, e.g. `1200,2" hail,Dallas` → old `["1200","2 hail,Dallas"]`, new `["1200,2 hail","Dallas"]` | High |
| 2 | [cross-org/image#74](https://github.com/cross-org/image/pull/74) | Copilot | Optimize hot paths in image processing with lookup tables and vectorized operations | "All optimizations maintain 100% test compatibility and handle edge cases robustly" | `src/utils/image_processing.ts` → `adjustBrightness`, `adjustExposure`, `adjustContrast` (exported) | Numeric table or pixel swatches | None (module has no imports) | `adjustBrightness(Uint8Array[100,100,100,255], 0.25)` → old `[163,163,163,255]`, new `[164,164,164,255]`. `adjustExposure(Uint8Array[2,2,2,255], 0.5)` → old `[2,2,2,255]`, new `[3,3,3,255]` | High |
| 3 | [elevate-for-humanity/Elevate-lms#341](https://github.com/elevate-for-humanity/Elevate-lms/pull/341) | Devin | refactor: consolidate duplicated utility functions into shared modules | "purely mechanical refactor. Every call site was verified to produce identical output" | `lib/payments/payment-plan.ts` → `formatCurrency(amount)` (exported, now a re-export of `lib/format.ts`) | Prices (before → after) | Old: none. New: relative `@/lib/format` (path alias, no npm) | `formatCurrency(416.67)` → old `"$416.67"`, new `"$417"`. `formatCurrency(49.5)` → old `"$49.5"`, new `"$50"`. Same file, `formatDate(new Date(NaN))` → old throws RangeError, new `"N/A"` | High for the divergence. "Unsaid" is contested: a Macroscope bot block in the PR body says "currency defaults to 0 fractional digits" |
| 4 | [TomNeyland/aggo#22](https://github.com/TomNeyland/aggo/pull/22) | Copilot | Replace lodash with modern JavaScript - eliminate external dependencies | "This preserves full MongoDB compatibility", "all 82 tests passing" | `src/modash/aggregation.ts` → `$group(collection, spec)`, `$skip(collection, count)` (exported) | Sorting (two lists with arrows) | Old: npm `lodash-es` ^4.17.21 + relative files. New: relative files only | `$group([{age:30},{age:25}], {_id:'$age', n:{$sum:1}})` → old `[{_id:25,n:1},{_id:30,n:1}]`, new `[{_id:30,n:1},{_id:25,n:1}]`. `$skip(threeDocs, -1)` → old all 3 docs, new only the last doc | High |
| 5 | [BUKAZU/React-portal#420](https://github.com/BUKAZU/React-portal/pull/420) | Copilot | Replace date-fns with Intl.DateTimeFormat and native Date utilities | "replaced `date-fns/parse` with `new Date(year, month-1, day)` to avoid UTC-midnight off-by-one". Lost validation is not mentioned | `src/_lib/date_helper.ts` → `Parse_EN_US(date_string)` (exported) | Dates (calendar) | Old: npm `date-fns` ^4.1.0. New: none | `"2024-02-30"` → old Invalid Date, new 1 Mar 2024. `"2024-13-01"` → old Invalid Date, new 1 Jan 2025 | High |
| 6 | [ZestfulNation/vue-hotel-datepicker#341](https://github.com/ZestfulNation/vue-hotel-datepicker/pull/341) (837 stars) | Copilot | Replace fecha with dayjs | "preserving the existing ordinal-suffix logic" (the body shows the old formula, the merged code is different) | `src/DatePicker/HotelDatePicker.vue` → method `configureI18n()` + `src/helpers.js` → `dateFormater(date, format)` | Dates (calendar heat map: days 21, 22, 23, 31) | Old: npm `fecha` ^4.2.3. New: npm `dayjs` ^1.11 + `advancedFormat`, `src/assets/i18n/en.js`. Logic is a `.vue` method with global locale state | Format `Do MMMM YYYY`, date 2020-01-21 → old `"21st January 2020"`, new `"21th January 2020"`. Same for 22 (`22th`), 23 (`23th`), 31 (`31th`). Still on the default branch today | High by reading. Hard to run standalone |
| 7 | [epam/ketcher#11869](https://github.com/epam/ketcher/pull/11869) (962 stars) | Copilot | #11868 - Refactor: Modern Math APIs should be used instead of legacy mathematical expressions | "improving readability without changing behavior" | `packages/ketcher-core/src/domain/entities/vec2.ts` → `Vec2.length()` (class method) | Numeric (digit diff) | `assert`, `toFixed` from `utilities` (alias inside the same package) | `new Vec2(3,3,3).length()` → old `4.242640687119285` (asserted exactly by the old unit test), new differs in the last digit (value not computed). The PR itself relaxed that test to `toBeCloseTo` and rewrote 34 expected `.ket` files, e.g. `-9.322047663079697` → `-9.322047663079694` | High that results differ. Exact new value unknown |
| 8 | [qapdex-maker/jules-sdk#29](https://github.com/qapdex-maker/jules-sdk/pull/29) (fork, 0 stars) | Jules | ⚡ Bolt: Optimize Unified Diff Parsing via Single-Pass State Machine | "improving parsing speeds by ~4.5x … while maintaining robust CRLF/Windows safety" | `packages/core/src/artifacts.ts` → `parseUnidiff(patch)`, `parseUnidiffWithContent(patch)` (exported) | Parser | Type imports from `./types.js`, `Platform` from `./platform/types.js` (relative) | `"--- a/foo.txt\n+++ b/foo.txt\n@@ -1 +1 @@\n-a\n+b"` (no `diff --git` line) → old `[{path:"foo.txt",changeType:"modified",additions:1,deletions:1}]`, new `[]`. With CRLF lines → old path `"f\r"`, new `"f"` | High |
| 9 | [ffflorian/schemastore-updater#1492](https://github.com/ffflorian/schemastore-updater/pull/1492) (26 stars) | Copilot | fix: replace date-fns with built-in Intl.DateTimeFormat | "produces identical output (`Sun, Jun 1, 2025, 04:26:14 GMT`), no behavior change" | `src/updater.ts` → `formatReadmeDate(date)` (NOT exported, module imports `node:fs`) | Dates / formatter | Old: npm `date-fns` 4.3.0. New: none | Any date when the runtime time zone is not UTC. In Europe/Kyiv, `new Date("2025-06-01T04:26:14Z")` → old `"Sun, Jun 1, 2025, 07:26:14 GMT"` (local time with a literal GMT label), new `"…, 04:26:14 GMT"`. Year 999 → old `0999`, new `999` | High for time zone. Medium for year padding |
| 10 | [bjohnson1279/spotify-wrapped-auditor#71](https://github.com/bjohnson1279/spotify-wrapped-auditor/pull/71) | Jules | ⚡ Bolt: Replace Date.parse with fast inline custom parser | "for standard `YYYY-MM-DDTHH:mm:ssZ` ISO strings" (scope stated, consequence not) | `src/filters.ts` → `applyWrappedFilters(deduped, config)` (exported) | Dates | Type import only. Reads `process.env.HOME_IP` (needs a shim in a Worker) | Two events, same track and artist: ts `2024-03-10T12:00:00.900Z` (ms_played 60000, reason_end `fwdbtn`) and `2024-03-10T12:02:00.100Z` (ms_played 40000). Old returns only the second (gap 119,200 ms < 120,000). New returns both (milliseconds ignored, gap 120,000) | High at parser level, medium-high for the function. Partly said |
| 11 | [effect-app/libs#737](https://github.com/effect-app/libs/pull/737) (84 stars) | Copilot | Replace lodash-style `get` with a simple dot-path traversal | "all callers use plain dot-notation string paths" (narrowing is stated) | `get(obj, path)`: old in `packages/effect-app/src/utils.ts`, new in `packages/infra/src/Store/Memory.ts` (function moved) | Parser (path accessor) | None | `get({"a.b":1}, "a.b")` → old `1`, new `undefined`. `get({a:[{b:1}]}, "a[0].b")` → old `1`, new `undefined`. `get({a:{b:1}}, "a..b")` → old `1`, new `undefined` | High for the divergence. Mostly said |
| 12 | [MetaMask/metamask-extension#41360](https://github.com/MetaMask/metamask-extension/pull/41360) (13.3k stars) | Copilot | refactor: convert permissions selectors to TypeScript | Author: "Extracts `getCaip25CaveatValue()` helper". A Cursor Bugbot block in the body: "it subtly changes caveat lookup behavior" | `app/scripts/controllers/permissions/selectors.ts` → `getAuthorizedScopesByOrigin(state)` and 4 sibling selectors | Permission state (not a role × action matrix) | npm `reselect`, `@metamask/chain-agnostic-permission` | Subject with a CAIP-25 caveat whose `value` is `null` → old `Map{"a.com" → null}`, new empty `Map`. Input violates the TS type | High by reading. Low demo value |
| 13 | [compulim/goodgraph#24](https://github.com/compulim/goodgraph/pull/24) (the known lead) | Copilot | Replace local `sorted-bin` with external `binsort` package (`BinSort`) | Move and rename only | Class `SortedBin` → `BinSort` from npm `binsort@0.1.0-main.202612180912.74c492d`. New code is not in the diff | Sorting | npm `binsort` (prerelease) | By reading `compulim/binsort` at commit `74c492d`: `DEFAULT_MAX_QUORUM` 2000 → 100 and the `key` getter is gone. Add 101 values → old 1 bin, new 2 bins. Sorted values stay the same | Medium. Stateful class, dependency swap. Not a good hero |

Read and rejected (no divergence found, useful as honest "0 changes" controls):
- `wyszynskik/RAZDWA#38` (Copilot, pricing engine split, pure, no deps). Faithful.
- `sockRa/Familjebudget#19` (Jules, `calculateMonthlyOverview` in one pass). Faithful.
- `ardatan/graphql-tools#8364` (Copilot, `lodash.sortby` → native sort). Careful port, needs `graphql`.
- `epam/ketcher` #11832, #11882, #11876, #9000, #8951 (Sonar-rule refactors). Faithful.
- `themkarimi/redisnavigator#28` (ROLE_PERMISSIONS dedupe). The four copies were identical.
- `theideaiq/monorepo#39`, `salmonloop/salmon-loop#388` (Jules regex rewrites). Equivalent.
- `glincker/thesvg#1094` (3.4k stars, `localeCompare` → `<`). Same result on ISO dates, reads module data.
- Not pure (component, database or DOM): `cptleftnut/DAVTradersPRO#29`, `nicholasxng/AG-beta#184`, `sandgraal/retro-games#167`, `iterating-io/iterating-editor#21`, `OuroborosCollective/*` sort PRs.

## 3. Top 5 in detail

### 3.1 WxboySuper/Graphical-Forecast-Creator#930 — `splitCsvLine` (parser)

Base `dfe2bd0`, head `78c235a`. Merged 2026-08-13. Still on the default branch.

Old:
```ts
let inQuotes = false; let fieldStart = 0;
for (let index = 0; index < line.length; index += 1) {
  const char = line[index];
  if (char === '"') inQuotes = !inQuotes;
  else if (char === ',' && !inQuotes) { pushField(index); fieldStart = index + 1; }
}
pushField(line.length);            // pushField strips all '"' from the field
```
New:
```ts
if (!line.includes('"')) return line.split(',');
return line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((field) =>
  field.includes('"') ? field.replace(/"/g, '') : field);
```
Reasoning. Old: a comma splits when the number of quotes BEFORE it is even. New: a comma splits when the number of quotes AFTER it is even. With an even total the two rules agree. With an odd total (one stray quote, for example an inch mark) they give opposite answers for every comma. `a,"b,c`: old splits at the first comma, new splits at the second.

### 3.2 cross-org/image#74 — `adjustBrightness` / `adjustExposure` (numeric)

Base `d49c6bd`, head `c7efc56`. Merged 2025-12-13. Module has no imports.

Old:
```ts
const adjust = Math.max(-1, Math.min(1, amount)) * 255;
result[i] = Math.max(0, Math.min(255, data[i] + adjust));   // result is a Uint8Array
```
New:
```ts
const adjustInt = (adjust + 0.5) | 0;
result[i] = lut[data[i] + adjustInt + LUT_OFFSET];           // lut clamps to 0..255
```
Reasoning. Old stores a float into a `Uint8Array`, which truncates: 100 + 63.75 = 163.75 → 163. New rounds the adjustment first: 63.75 → 64, so 164. Every pixel moves by one level whenever `amount * 255` has a fraction of 0.5 or more. Same pattern in `adjustExposure` (old `2 * 1.414 = 2.83 → 2`, new `(2.83 + 0.5) | 0 = 3`) and `adjustContrast` (old truncates, new `Math.round`). `composite` also changed: `outA > 0` became `outA > 0.001`.

### 3.3 elevate-for-humanity/Elevate-lms#341 — `formatCurrency` (prices)

Base `087c2c5`, head `0099d87`. Merged 2026-06-08.

Old, `lib/payments/payment-plan.ts`:
```ts
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD',
    minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount);
}
```
New, same file: `export { formatCurrency, formatDate } from '@/lib/format';` and in `lib/format.ts`:
```ts
export function formatCurrency(amount: number, opts = {}): string {
  const { cents = false, minimumFractionDigits = 0, maximumFractionDigits = 0 } = opts;
  ...
}
```
Reasoning. The payment-plan copy allowed up to 2 fraction digits. The shared function defaults to 0. A monthly payment of 416.67 is now shown as `$417`. The same PR also changes a private `formatCurrency` in `lib/documents/generate-detailed-mou-pdf.ts` (old default 2 digits, `$1,500.00`; new `$1,500`) and `formatHours` in `lib/programs/catalog.ts` (old runtime locale, new `en-US`). Caveat: the PR body contains a Macroscope bot summary that lists "currency defaults to 0 fractional digits" as a risk, while the author's own text says "identical output".

### 3.4 TomNeyland/aggo#22 — `$group` (order of results)

Base `9e29790`, head `6e4f4d6`. Merged 2025-09-13.

Old:
```ts
const groups = chain(collection).groupBy(obj =>
  _idSpec ? JSON.stringify($expression(obj, _idSpec)) : null);
return groups.map(members => { ... }).value();
```
New:
```ts
const groupsMap = new Map<string, Document[]>();
for (const obj of collection) {
  const key = _idSpec ? JSON.stringify($expression(obj, _idSpec)) : 'null';
  if (!groupsMap.has(key)) groupsMap.set(key, []);
  groupsMap.get(key)!.push(obj);
}
for (const members of groupsMap.values()) { ... results.push(result); }
```
Reasoning. lodash `groupBy` builds a plain object. JavaScript lists integer-like keys (`"25"`, `"30"`) first, in ascending order. A `Map` keeps first-seen order. So grouping by a non-negative integer field used to come out sorted by that number and now comes out in input order. String ids are not affected. Second change in the same file: `drop(collection, count)` → `collection.slice(count)`. lodash clamps a negative count to 0, `slice(-1)` returns the last element. Third: the new `isEqual` returns `false` for two equal `Date` objects and for `NaN` vs `NaN`, lodash returned `true`.

### 3.5 BUKAZU/React-portal#420 — `Parse_EN_US` (dates)

Base `48d1297`, head `e26d7fd`. Merged 2026-06-24.

Old:
```ts
function Parse_EN_US(date_string: string) {
  return parse(date_string, 'yyyy-MM-dd', new Date());   // date-fns
}
```
New:
```ts
function Parse_EN_US(date_string: string): Date {
  const [year, month, day] = date_string.split('-').map(Number);
  return new Date(year, month - 1, day);
}
```
Reasoning. date-fns `parse` validates the month and the day of month and returns Invalid Date for impossible dates. The `Date` constructor rolls them over: 30 February becomes 1 March, month 13 becomes January of the next year. Also `"0099-01-01"`: old year 99, new year 1999 (two-digit year rule of the constructor, medium confidence). The stated reason in the PR ("avoid UTC-midnight off-by-one") does not apply: date-fns `parse` already returned local time.

### Runners-up worth a look for the video

- **vue-hotel-datepicker#341** has the best story: 837 stars, the PR says "preserving the existing ordinal-suffix logic", and every 21st, 22nd, 23rd and 31st now prints `21th`, `22th`, `23th`, `31th`. It maps exactly to the calendar heat map. Merged code: ``ordinal: (D) => `D[${D < 10 ? ordinals[(D % 10) - 1] : ordinals[ordinals.length - 1]}]` `` with `en.ordinal = ['st','nd','rd','th','th','th','th','th','th','th']`. Old code: `D + ['th','st','nd','rd'][D % 10 > 3 ? 0 : ((D - (D % 10) !== 10) * D) % 10]`. The added test covers days 1–11 only. Cost: the logic is a Vue method plus global locale state, and it needs `fecha` and `dayjs`.
- **epam/ketcher#11869** is the PR that contradicts itself: "without changing behavior" and 34 regenerated expected files in the same diff. Cost: class method.

## 4. What this means for the engine (short)

- Three of the top items need an npm package for the OLD side only (`lodash-es`, `date-fns`, `fecha`). The bundler must fetch packages at build time. "No network" can only apply to the run inside the Worker.
- Functions get moved, deleted or turned into a re-export (#3, #11). Detection must follow re-exports and match by name across files.
- Class methods (#7), non-exported functions (#9), `.vue` methods (#6) and `process.env` reads (#10) fall outside "exported pure function". Items #1, #2, #3, #5, #8 are inside it.
- Random inputs will not find most of these. Needed generators: strings with an odd number of quotes, amounts with a fraction, impossible dates, integer-like group keys, negative counts, days 20–31, timestamps with milliseconds or offsets.
- Path aliases (`@/lib/format`, `utilities`) must be resolved from each repo's tsconfig.

## 5. What I could not check

- Nothing was executed. Old and new results come from reading the code and from knowledge of library behaviour.
- Library internals taken from memory, not from source: `fecha.format` throwing on non-Date input, dayjs `advancedFormat` re-parsing the ordinal string, date-fns `parse` validation and `yyyy` padding, date-fns `format` using local time, lodash `groupBy` / `drop` / `isEqual` semantics, the exact V8 result of `Math.hypot(3, 3)`.
- For ketcher#11869 the new value of `Vec2.length()` is not known. Only the fact of a change is evidenced by the PR's own test and data edits.
- For goodgraph#24 the published npm package was not read. The comparison uses the `compulim/binsort` repository at commit `74c492d`, taken from the version string. Whether goodgraph's public API exposes the bin layout was not checked.
- For MetaMask#41360 the behaviour of `getEthAccounts(null)` was not checked.
- Whether later commits reverted a change was checked only for #1, #2 and #6 (all three still on the default branch).
- The search API cannot search diff content. Search was by title and body words only, so the real pool is far larger than what was sampled. Cursor and Claude app PRs were listed but no diff from them was read.
- No hero for the permission matrix or the state-machine graph. About 20 queries on permissions, roles, transitions and reducers returned feature work, database-bound code or faithful refactors.
- Path-alias and build details of each repo (tsconfig, bundler) were not inspected.
