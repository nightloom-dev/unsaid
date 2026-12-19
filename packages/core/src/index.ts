/** The only entry of `@unsaid/core`: the shared types, the two ports, and the engine functions. */
export * from './pr.ts';
export * from './functions.ts';
export * from './inputs.ts';
export * from './run.ts';
export { discover } from './discover/index.ts';
export { planInputs } from './domains/index.ts';
export { diffRun, probe, run } from './diffrun/index.ts';
export type { DiffRunOptions, DiffRunResult, Divergence } from './diffrun/index.ts';
