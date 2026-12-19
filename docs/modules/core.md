# core

**Purpose.** The pure engine in the centre: the types every stream shares, the two ports to the outside (`FileReader`, `Executor`), and the functions that turn a pull request snapshot into behaviour groups. No network, no DOM, no Node built-ins; time and randomness come in as arguments.

**Entry.** `packages/core/src/index.ts`, imported as `@unsaid/core` from `web/` and by a relative path with `.ts` inside `packages/`. Inner modules (`discover/`, `domains/`, `diffrun/`, `shrink/`, `group/`) are reached only through it; the core itself imports `packages/codec` by relative path.

## Exports

| File | Names |
|---|---|
| `pr.ts` | `PrRef`, `Side`, `FileStatus`, `PrCommit`, `PrFile`, `PrSnapshot`, port `FileReader` |
| `functions.ts` | `TypeShape`, `FieldShape`, `Param`, `CannotRunCode`, `CannotRun`, `FunctionSite`, `Literals`, `FunctionPair`, signature `Discover` |
| `inputs.ts` | `GeneratorSpec`, `TemplatePart`, `RecordField`, `GENERATOR_LIMITS`, `generatorSpecSchema` (zod), `SpecSource`, `PlannedSpec`, `ParamPlan`, `InputPlan`, signature `PlanInputs` |
| `run.ts` | `Outcome`, `sameOutcome`, `RunEnv`, port `Executor`, `ChangeKind`, `hash32`, `Example`, `Group`, `FunctionReport`, `Budget`, `DEFAULT_BUDGET`, `Progress`, `RunOptions`, `ProbeResult`, signatures `Run`, `Probe` |
| `discover/` | `discover(snapshot, read)` |
| `domains/` | `planInputs(pair, proposed?)` |
| `diffrun/` | `run(pair, plan, exec, options)`, `diffRun(functionId, inputs, exec, options)`, `probe(pair, args, exec)`, `Divergence`, `DiffRunOptions`, `DiffRunResult` |

All of it is implemented. `shrink/` and `group/`, and `generate` of `domains/`, are used by `run` only and are not exported.

Order for one function: `discover` → (the bundler builds `pair.old` and `pair.new`; the sandbox makes an `Executor` from them) → `planInputs(pair, modelPlans)` → `run(pair, plan, exec, { now })`. A pair with `cannotRun` is never built: `run` returns its `cannot-run` report without a call.

## Decisions

**Pull request and functions**
- `PrSnapshot.body` is `''` when the pull request has no description. Commits are oldest first. `FileStatus` uses GitHub's own words.
- `FileReader` answers `null` for a file that does not exist at that commit and rejects only when no host could be reached.
- `FunctionPair.id` is `<path>#<exportName>` of the new side (of the old side for a removed function). `exportName` is `default` for a default export. A site's `path` is the changed file that exports the name, also when it only re-exports it.
- `FunctionPair.params` follow the old side's signature: the inputs are what existing callers pass. A parameter added by the pull request gets no generated values.
- `async` is information only: the executor awaits every result.
- A rest parameter is `unsupported-param`. A destructured parameter is named `arg<i>`.
- `TypeShape.object` has `fields` and an optional `index` for other string keys. `unknown` means "did not resolve"; `unsupported` means "no generated value can stand for it" and leads to "cannot run".

**Generators**
- No optional fields in `GeneratorSpec`: `float.decimals`, `string.alphabet` (`null` = default), `template` slot `pad` and `record` field `optional` are always written.
- `template` is a list of parts, each fixed `text` or a `slot` with zero padding. `tokens` joins picked tokens with nothing between them.
- `generatorSpecSchema` rejects unknown keys, every size past `GENERATOR_LIMITS`, `min` above `max`, text that is not a date, nesting deeper than 6 and a spec that could make more than 5,000 values in one input.
- A `constant` holds an `Encoded` value, so a key such as `$sum` is written `$$sum`.
- Spec ids are unique in an `InputPlan`; `Example.specIds[i]` is the spec that made `args[i]`.

**Run**
- A thrown value that is not an `Error` is the outcome `throw` with name `Thrown` and message `show(encode(value))`.
- `sameOutcome`: same kind, and the same value, or the same error name and message. Two timeouts are the same.
- `Executor.call` never rejects because of the function under test; it rejects only when the executor itself cannot work, and that rejects the run. The time limit per call belongs to the executor, the limit per function (`Budget.maxMs`) to the core.
- The clock is `RunOptions.now`. `Run` takes an options object where the map's outline had `onProgress?`: the core has no clock of its own.
- `FunctionReport.env` is `null` when nothing was executed. `cannotRun` is present exactly when `status` is not `ran`.
- `Group.path` starts at `$` (the whole result): `$[].total`.
- `RunEnv.frozenNow` is milliseconds since the epoch.

**Differential run (`diffrun/`)**
- Batches of `batchSize` inputs go to `old` and `new` at the same time, in input order; the next batch waits for both.
- The first batch is sent twice. A side whose second answer differs from its first is `hidden-state`. A timeout on either try is not compared.
- Any `blocked` outcome ends the run as "cannot run" with that reason; divergences found before it are dropped.
- The input budget cuts the list before the run; the time budget is checked before each batch. `stopped` says which one ended the run, and `inputsRun` is always the real count.
- No shrinking and no grouping yet: `divergences` is the raw list, with the position of each input.
- Tests use an in-process executor over two local functions (`src/fixtures/index.ts`, `localExecutor`). No code from a pull request is imported or evaluated.

**Discovery (`discover/`)**
- The parser is `typescript`, loaded with `import('typescript')` on the first call, used through `createSourceFile` only. File text is never evaluated; each file is read at most once per side and call.
- Files, the exports of a file, the imports of a module and the pairs are read at the same time (each read is a request in the browser); the loaders keep one promise per path and the pairs are sorted at the end, so the answer never depends on timing. `discover(snapshot, read, onProgress?)` calls `onProgress(done, total)` each time a changed source file is done.
- An import is tried as the files TypeScript would try, in its order from a TypeScript file (`.ts`, `.tsx`, `.d.ts`, `/index.*` of those, then JavaScript), JavaScript first from a JavaScript file. A `.d.ts` file is read for its types only. An import of data or a style or asset (`.json`, `.css`, `.svg`, …) asks for no file.
- Source files are the changed `.ts .tsx .js .jsx .mjs` files that are not `.d.ts`; a renamed file is read at `previousPath` on the old side.
- "Same text" compares the tokens of the declaration joined by one space: comments, whitespace and trailing commas do not count; quote style does.
- Tier 2 looks at every top-level declaration of the file that the function reaches (directly or through others) and at the reached body of every value it imports from another changed file. Type declarations do not count.
- Re-exports are followed for 5 hops: `export { f } from`, `export { f }` of an imported name, tsconfig `paths` (root `tsconfig.json`, read once per side). `export *` is not followed. The site stays the changed file that exports the name.
- A function that leaves one changed file and appears in another under the same export name (exactly one of each) is one pair that moved; otherwise it is `added` or `removed`.
- Types are read from the function's file and from the files it imports, relative or through `paths`, `.d.ts` files included (all their type names, so nested references resolve). A parameter without an annotation borrows the other side's annotation at the same position, then the kind of its default value.
- A TypeScript `this` parameter is not a parameter. An optional parameter whose type cannot be generated (an optional callback) becomes `undefined` and the function still runs.
- Static "cannot run", first found: a generator function (`hidden-state`); `this` used in a non-arrow function it reaches (`hidden-state`); a module-level `let`/`var` it reaches (`hidden-state`); a value import from `fs` (`file-system`), another Node built-in (`node-builtin`) or a database driver (`database`); the globals `fetch XMLHttpRequest WebSocket EventSource navigator importScripts` (`network`), `document window localStorage sessionStorage location history alert` (`dom`), `process require Buffer __dirname __filename` (`node-builtin`); a call of `eval` or `Function` (`eval`). A parameter or local of the same name hides the global.
- Literals come from the function and the declarations it reaches, on both sides: numbers (negative under a minus sign), strings, template text, regular expression sources; at most 64 of each kind.

**Input domains (`domains/`)**
- `seed` is `hash32(functionId)`; `runs` is `DEFAULT_BUDGET.maxInputs`. Inputs are made by fast-check arbitraries from one `pure-rand` `xoroshiro128plus` stream: for each input, each parameter picks one of its specs (uniformly, seeded) and draws from it; every second input leans to small and edge values. Repeated inputs (same canonical text) are dropped, so fewer than `runs` inputs may come out. Same plan, same list.
- Type specs: `string` 0–12 characters (printable ASCII and a few others); `number` an integer from −100 to 100, a float from −1000 to 1000 with 2 decimals, a float from −2 to 2 with 3 decimals; `date` 1970–2100 plus an Invalid Date; arrays 0–6 items; bytes 0–8 elements; `map` and `set` only empty (the catalogue has no kind for them); `unknown` a small integer, a short string, a boolean, `null`, `undefined` or a short integer array; nesting deeper than 3 is `null`; an optional parameter also gets `undefined`.
- Literal specs, for parameters that can take them: each number `n` gives `n−1`, `n`, `n+1`; strings give a `tokens` spec (every character, every literal up to 40 characters, non-negative integer literals as text), a `string` over the characters of the literals plus `ab01 `, and the literals themselves.
- Model specs: at most 12 per parameter, each checked by `generatorSpecSchema`. Every spec id is rewritten as `<param>:<source><i>`, so proposal ids never collide.

**Shrinking and grouping (`shrink/`, `group/`)**
- `Group.path` uses `[]` for an item of a list: the index is left out, so the same change at different positions is one group (`$[].total`). Two lists with the same items in another order are `order-changed`; `type-changed` compares `number` (with `NaN`, `±Infinity`, `-0`), `bigint`, `string`, `boolean`, `null`, `array`, `object`, `date`, `map`, `set`, the typed array name and the class name of an instance. Dates, maps, sets and objects with other keys are `value-changed` at their own path.
- `Group.id` is `hash32("<functionId>|<kind>|<path>")` in 8 hex digits. Groups are sorted by count, then id.
- Shrinking starts from the example with the shortest canonical arguments and is greedy: each step takes the first smaller candidate (fast-check `shrink`, one argument at a time, at most 24 per argument) whose outcomes keep the same kind and path and are not `blocked`. At most 60 steps, candidates in batches of `batchSize`, the 12 largest groups only, and no batch after `2 × maxMs` from the start of the run. Arguments that only diverge together can stop it at a local minimum (H2 stops at `[0], 0.07`, not `[0], 0.002`).
- `holds` tests each parameter for `is empty`, `has an odd count of "`, `is not an integer`, `is negative` over every example of the group, not only the first 20.

**Fixtures**
- `src/fixtures/index.ts` (tests only): `localExecutor`, `snapshotOf`, and `HEROES`, five pairs of our own minimal code with the change kinds of H1–H5. `src/heroes.test.ts` runs each through `discover`, `planInputs` and `run`. H1–H4 are found from types and literals alone; H5 (a day the month does not have) needs a model `template` spec.
