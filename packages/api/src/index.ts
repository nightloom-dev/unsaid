/** The only entry of `@unsaid/api`: the HTTP contract between web and server, the step key, and the gallery file format. */
export * from './briefs.ts';
export * from './routes.ts';
export * from './gallery.ts';
// The core types the contract is made of, for packages that may import only this one (packages/screen).
export type { ChangeKind, Example, Group, Outcome, ParamPlan, PrRef, ProbeResult } from '../../core/src/index.ts';
// The catalogue check, for the server that reads the model's generator proposals.
export { generatorSpecSchema } from '../../core/src/index.ts';
export type { GeneratorSpec } from '../../core/src/index.ts';
