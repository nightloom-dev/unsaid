# screen

**Purpose.** The OpenUI view library without React, and everything around a screen program that both the server and the browser need: the tools a program calls, the prompt of model step 3, the lint every program passes before it is shown (INV-4), and the default screen.

**Entry.** `packages/screen/src/index.ts`. It imports `@openuidev/lang-core` 1.3.1, zod, and types only from `packages/api`.

## Exports

| File | Names |
|---|---|
| `views.ts` | `views` (every view by name), `groupViews`, `controls`, `library`, `ROOT` (`'FunctionScreen'`), `ViewName`, `ViewProps<N>` |
| `tools.ts` | `groupArgsSchema`, `probeArgsSchema`, `groupMutationArgsSchema`, `GroupToolResult`, `ProbeToolResult`, `isGroupResult`, `isProbeResult`, `QUERY_TOOLS`, `MUTATION_TOOLS`, `toolSpecs` |
| `prompt.ts` | `screenSystemPrompt`, `promptFor(fn, groups)`, `dataBlock(value)` |
| `lint.ts` | `lint(program, known, { partial }?)`, `Known`, `LintResult`, `MAX_TEXT` |
| `default.ts` | `defaultScreen(fn, groups)` |

## How the library is defined

Each view is `defineComponent({ name, description, props, component: null })` of lang-core, so it carries `{ name, description, props, ref }`. The props are a zod object whose key order is the argument order in a program. A slot that holds other views uses their `ref` (`z.union([GroupCard.ref, …])`), which is how OpenUI names them in signatures. `library = createLibrary({ components: Object.values(views), root: ROOT })` gives the prompt (`library.prompt(…)`) and the parser schema (`library.toJSONSchema()`). The web defines each view again with react-lang's `defineComponent({ ...views.X, component })` and its own `createLibrary`; the names and props stay these.

| View | Arguments |
|---|---|
| `FunctionScreen` (root) | `fn` (function id), `children: (GroupCard \| Note \| Console)[]` |
| `GroupCard` | `group` (a `Query("group")` result), `title` (model text), `view` (one group view), `intend?`, `flag?` (actions) |
| `BeforeAfterTable`, `Calendar`, `TwoLists`, `StringDiff`, `CellGrid`, `Tree`, `ValueDiff` | `group` |
| `Console` | `fn`, `controls` (one per parameter, in order), `result` (a `Query("probe")` result) |
| `TextInput`, `NumberInput`, `DateInput`, `Toggle`, `Select`, `ListInput`, `JsonInput` | `param` (name), `value` (a `$variable`, two-way bound: `reactive(z.unknown())`; the control writes an encoded value) |
| `Note` | `text` (model text) |

`group` and `result` are tagged `GroupQuery` and `ProbeQuery` in the prompt; at run time they hold `{}` until the tool answers (`isGroupResult`, `isProbeResult` tell).

## Tools

The pipeline provides them as the Renderer's `toolProvider`; arguments come from a program, so it checks them with the exported schemas.

- Query `group({ id })` → `GroupToolResult` = `Group & { label?: Label; intended: boolean }` (no label: not checked).
- Query `probe({ fn, args })` → `ProbeResult`; `args` has one encoded value per parameter, `null` until a control is set.
- Mutation `mark_intended({ group })`, Mutation `flag({ group })` (opens the flag sheet).

## Prompt

`screenSystemPrompt` is `library.prompt({ preamble, tools: toolSpecs, toolCalls: true, bindings: true, builtinFunctions: false, toolExamples: [example], additionalRules })`: fixed text, so the provider caches it. Its rules: only these views and `Query`, `Mutation`, `Action`, `@Run`; one card per group in the given order with its view picked from the data; one console; no number literal; no digit in any string except ids; text plain, at most 80 characters, never judging the code or its author. OpenUI's generic sections mention components we do not have (Button, Form, …); a rule says they are not available. `promptFor(fn, groups)` is the user message: the function and the groups (without counts) as JSON in `dataBlock`, which escapes `<` so nothing inside can close `</data>`.

## Lint

`lint(program, { functionId, groupIds, params })` parses with `createParser(library.toJSONSchema(), ROOT)` and also walks every statement (`split`, `tokenize`, `parseExpression`, `walkAST`), because the parser leaves statements root does not reach unchecked. It reports: parser errors, no root, a cut-off program, unresolved names, unknown components (anything outside the library and the four calls), unknown query or mutation tools, unknown function, group or parameter ids, number literals, a digit or over 80 characters in any string that is not an id, a group view or card not fed by a group query, a console whose result is not a probe query, a probe whose `args` are not one `$variable` per parameter, a control without a `$variable`, a control whose `$variable` is not the probe's argument for its parameter, and a group that is not queried. `{ partial: true }` checks the complete lines of a program still streaming, and only for what later lines cannot change (components, numbers, text).

## Default screen

`defaultScreen(fn, groups)` writes a program that always passes lint: per group a card titled by its `ChangeKind` (no digits), the view by rule (a date in the outputs → `Calendar`; order changed → `TwoLists`; number changed → `BeforeAfterTable`; a list of strings → `CellGrid`; a string → `StringDiff`; a plain object → `Tree`; numbers or booleans → `BeforeAfterTable`; else `ValueDiff`), then a console with a control by parameter kind (string, number, boolean, date, enum and literal, array and tuple; anything else `JsonInput`) bound to `$p0…`.
