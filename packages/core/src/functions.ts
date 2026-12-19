import type { BytesType } from '../../codec/src/index.ts';
import type { FileReader, PrSnapshot } from './pr.ts';

/** One field of an object shape. */
export interface FieldShape {
  name: string;
  shape: TypeShape;
  optional: boolean;
}

/** The shape of a parameter type, read from the syntax alone (no type checker). */
export type TypeShape =
  | { kind: 'string' }
  | { kind: 'number' }
  | { kind: 'boolean' }
  | { kind: 'bigint' }
  | { kind: 'date' }
  | { kind: 'null' }
  | { kind: 'undefined' }
  /** A literal type such as `'usd'`, `42` or `true`. */
  | { kind: 'literal'; value: string | number | boolean }
  /** A TypeScript `enum`: its name and the values of its members, in source order. */
  | { kind: 'enum'; name: string; values: (string | number)[] }
  | { kind: 'array'; element: TypeShape }
  /** A fixed-length tuple. An optional element is a union with `undefined`. */
  | { kind: 'tuple'; elements: TypeShape[] }
  /** Named fields, plus `index` when any other string key is allowed (`Record<string, V>`, an index signature). */
  | { kind: 'object'; fields: FieldShape[]; index?: TypeShape }
  | { kind: 'union'; options: TypeShape[] }
  /** A typed array or an `ArrayBuffer`. */
  | { kind: 'bytes'; type: BytesType }
  | { kind: 'map'; key: TypeShape; value: TypeShape }
  | { kind: 'set'; element: TypeShape }
  /** A type that did not resolve (`any`, `unknown`, a generic, a type from a package): inputs come from literals and the model. */
  | { kind: 'unknown' }
  /** A type no generated value can stand for (a function, a class instance, a DOM node); `reason` is short text for the card. */
  | { kind: 'unsupported'; reason: string };

/** One parameter of a function pair. */
export interface Param {
  /** The name in the source; `arg<i>` for a destructured parameter. */
  name: string;
  shape: TypeShape;
  /** True when the parameter has `?` or a default value. */
  optional: boolean;
  /** The type annotation as written, or an empty string when there is none. */
  typeText: string;
}

/** Why a function cannot be run. */
export type CannotRunCode =
  /** The function exists only on the new side. */
  | 'added'
  /** The function exists only on the old side. */
  | 'removed'
  /** A parameter takes a function, a class instance, a DOM node, or the function has a rest parameter. */
  | 'unsupported-param'
  /** The code uses a Node built-in module. */
  | 'node-builtin'
  /** An import could not be resolved or loaded. */
  | 'import-unresolved'
  | 'network'
  | 'dom'
  | 'file-system'
  | 'database'
  /** The answer depends on something outside the arguments: module state, or a side that answers differently to the same input twice. */
  | 'hidden-state'
  /** The code evaluates text as code. */
  | 'eval'
  | 'build-failed'
  /** The build passed a size limit (files or bytes per side). */
  | 'too-large'
  /** A budget of the analysis was spent before this function was reached. */
  | 'limit';

/** The reason on a "cannot run" card: a fixed code and one line of detail (an API name, an import, the first error line). */
export interface CannotRun {
  code: CannotRunCode;
  detail: string;
}

/** Where one side exports the function: the module to build and the export to take from it. */
export interface FunctionSite {
  /** A changed file, relative to the repo root. For a re-export this is the file that re-exports, not the file with the body. */
  path: string;
  /** The exported name; `default` for a default export. */
  exportName: string;
}

/** Number and string literals found in the bodies of both sides, without duplicates, sorted ascending. */
export interface Literals {
  numbers: number[];
  strings: string[];
}

/** One exported function as it is on both sides of the pull request. */
export interface FunctionPair {
  /** `<path>#<exportName>` of the new side, or of the old side when the function was removed. Unique in a snapshot and stable between runs. */
  id: string;
  /** The name shown to the user: the export name, or the local name for a default export. */
  name: string;
  /** `null` when the function was added by the pull request. */
  old: FunctionSite | null;
  /** `null` when the function was removed by the pull request. */
  new: FunctionSite | null;
  /** 1: the function's own text differs. 2: same text, but something it references in its file or in a relative import differs. */
  tier: 1 | 2;
  /** True when either side is declared `async` or annotated as returning a `Promise`. Information only: the executor awaits every result. */
  async: boolean;
  /** The parameters inputs are generated for: the old side's signature (what existing callers pass); a type the old side lacks is taken from the new side. */
  params: Param[];
  /** Source text of the function on the old side (for a re-export: the body it leads to, when found); empty when the side is absent. */
  oldText: string;
  /** Source text of the function on the new side, by the same rule. */
  newText: string;
  literals: Literals;
  /** Present when the function is known not to be runnable before any run; then it is never built or run. */
  cannotRun?: CannotRun;
}

/**
 * Finds the exported functions the pull request changed, on both sides, and pairs them by export name.
 * Reads only through `read`, many files at a time; a rejection from `read` rejects the result. The result is sorted by `id`.
 * `onProgress` is called each time a changed source file is done: its exported functions read and paired.
 */
export type Discover = (snapshot: PrSnapshot, read: FileReader, onProgress?: (done: number, total: number) => void) => Promise<FunctionPair[]>;
