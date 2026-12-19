# core

**Purpose.** The pure engine in the centre: the types every stream shares, the two ports to the outside (`FileReader`, `Executor`), and the functions that turn a pull request snapshot into behaviour groups. No network, no DOM, no Node built-ins; time and randomness come in as arguments.

**Entry.** `packages/core/src/index.ts`, imported as `@unsaid/core`. Inner modules (`diffrun/`, later `discover/`, `domains/`, `shrink/`, `group/`) are reached only through it.

## Exports

| File | Names |
|---|---|
| `pr.ts` | `PrRef`, `Side`, `FileStatus`, `PrCommit`, `PrFile`, `PrSnapshot`, port `FileReader` |
| `functions.ts` | `TypeShape`, `FieldShape`, `Param`, `CannotRunCode`, `CannotRun`, `FunctionSite`, `Literals`, `FunctionPair`, signature `Discover` |
| `inputs.ts` | `GeneratorSpec`, `TemplatePart`, `RecordField`, `GENERATOR_LIMITS`, `generatorSpecSchema` (zod), `SpecSource`, `PlannedSpec`, `ParamPlan`, `InputPlan`, signature `PlanInputs` |
| `run.ts` | `Outcome`, `sameOutcome`, `RunEnv`, port `Executor`, `ChangeKind`, `Example`, `Group`, `FunctionReport`, `Budget`, `DEFAULT_BUDGET`, `Progress`, `RunOptions`, `ProbeResult`, signatures `Run`, `Probe` |
| `diffrun/` | `diffRun(functionId, inputs, exec, options)`, `probe(pair, args, exec)`, `Divergence`, `DiffRunOptions`, `DiffRunResult` |

Implemented now: the types, `generatorSpecSchema`, `sameOutcome`, `diffRun`, `probe`. `Discover`, `PlanInputs` and `Run` are signatures; their functions arrive with `discover/`, `domains/`, `shrink/` and `group/`.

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
- `Group.path` starts at `$` (the whole result): `$[0].total`.
- `RunEnv.frozenNow` is milliseconds since the epoch.

**Differential run (`diffrun/`)**
- Batches of `batchSize` inputs go to `old` and `new` at the same time, in input order; the next batch waits for both.
- The first batch is sent twice. A side whose second answer differs from its first is `hidden-state`. A timeout on either try is not compared.
- Any `blocked` outcome ends the run as "cannot run" with that reason; divergences found before it are dropped.
- The input budget cuts the list before the run; the time budget is checked before each batch. `stopped` says which one ended the run, and `inputsRun` is always the real count.
- No shrinking and no grouping yet: `divergences` is the raw list, with the position of each input.
- Tests use an in-process executor over two local functions written in the test. No code from a pull request is imported or evaluated.
