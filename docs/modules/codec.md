# codec

**Purpose.** Values as canonical JSON. Everything a function takes or returns crosses the sandbox boundary, sits in a gallery file and is compared in this one form. Pure: no network, no DOM, no Node built-ins, no clock, no randomness. Imports nothing from the repo.

**Entry.** `packages/codec/src/index.ts`, imported as `@unsaid/codec`.

## Exports

| Name | What it is |
|---|---|
| `Encoded` | A JSON value: `null`, boolean, finite number, string, array, plain object, or a tagged form |
| `Tagged` | The tagged forms: an object whose `$` key is one of `undefined`, `nan`, `inf`, `-inf`, `-0`, `bigint`, `date`, `map`, `set`, `bytes`, `regexp`, `error`, `instance`, `unsupported` |
| `BytesType` | `ArrayBuffer` or the name of a typed array |
| `encode(value): Encoded` | Any JavaScript value to `Encoded`. Never throws |
| `decode(e): unknown` | Back to a JavaScript value. Never throws |
| `same(a, b): boolean` | The equality of the differential run |
| `show(e): string` | One line of display text, console style |
| `toSource(e): string` | A JavaScript expression that evaluates to `decode(e)`: for "copy as test" and the flag text |
| `canonical(e): string` | The canonical text `same` compares; also a stable key for a value |
| `isTagged(e): e is Tagged` | Shape-checked narrowing; use it before reading `e.$` |
| `MAX_DEPTH`, `MAX_NODES`, `SHOW_ITEMS` | The three limits (100 levels, 100,000 nodes, 50 items shown) |

Fields of the tagged forms: `bigint { value }` (decimal text) · `date { iso }` (`null` = Invalid Date) · `map { entries: [key, value][] }` · `set { values }` · `bytes { type, values }` · `regexp { source, flags }` · `error { name, message }` · `instance { name, props }` · `unsupported { what }`.

## Decisions

- **A plain object never has a key `$`.** A key that starts with `$` is stored with one more `$` (`$sum` → `$$sum`); `decode` and `show` take it off. Hand-written JSON with a single `$` prefix is still read as that key.
- **`same` is strict on values and blind to order of writing.** `-0` is not `0`; `NaN` is `NaN`; `{ a: undefined }` is not `{}`; `[undefined]` is not `[null]`; `1` is not `1n`; a `Uint8Array` is not an array and not a `Uint8ClampedArray`. Key order does not count.
- **Map and set order is canonical, not insertion order.** Entries are sorted by their canonical text, so two maps with the same entries are the same. Array order always counts.
- **A hole in a sparse array is `undefined`.** `[1, , 3]` and `[1, undefined, 3]` are the same; the length is kept.
- **A date is its UTC instant** (`toISOString`); an Invalid Date is `iso: null`. A view that shows a local day converts with the time zone of the run.
- **An error is name plus message.** Stack, cause and extra fields are dropped.
- **A class instance is `instance`**: constructor name and own enumerable string-keyed properties. `decode` gives a plain object back.
- **`unsupported` instead of a throw.** Functions, symbols, promises, weak collections, boxed primitives, a cycle (marked where it closes; a shared object that is not a cycle is encoded twice), a getter that throws, nesting past `MAX_DEPTH`, a value past `MAX_NODES`. `decode` turns it into `undefined`.
- **`isTagged` checks the whole shape.** A malformed tagged object (unknown tag, missing field) counts as a plain object, so `decode`, `show` and `canonical` are total on any JSON.
- **`encode` output is already canonical**: `JSON.stringify(encode(a)) === JSON.stringify(encode(b))` exactly when `same`. `canonical` exists for values written by hand or by the model.
- **`show` is display text, not JavaScript source**: `Date(2024-03-01T00:00:00.000Z)`, `Invalid Date`, `Uint8Array [163, 255]`, `Map { "k" => 1 }`, `<function>`. Strings keep quotes and escapes. A collection is cut after `SHOW_ITEMS` items with "… N more".
- **`toSource` is JavaScript source, whole and uncut**: `new Date("2024-03-01T00:00:00.000Z")`, `new Date(NaN)`, `new Uint8Array([163, 255])`, `new Uint8Array([7]).buffer`, `new Map([["k", 1]])`, `new RegExp("a/b", "g")`, `new RangeError("…")` (other error names through `Object.assign(new Error(…), { name })`), `-0`, `10n`, `undefined`. An `instance` is written as a plain object and `unsupported` as `undefined`, as `decode` rebuilds them. The key `__proto__` is written `["__proto__"]` so it stays an own key. An object literal needs parentheses in statement position. Tests check it by parsing the text with the TypeScript parser, never by running it.
- **Files**: `encoded.ts` (types, shape check, `canonical`, `same`), `convert.ts` (`encode`, `decode`), `text.ts` (`show`, `toSource`); `index.ts` is the only entry.
