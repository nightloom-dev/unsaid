/** The only entry of the pipeline: one analysis from a pull request to its verdict, for the screens. */
import { adapters } from './adapters.ts';
import { createPipeline } from './analyse.ts';

/** Starts an analysis: `'live'` asks GitHub and the server; `{ gallery }` reads a recorded file and makes no /api call. */
export const start = createPipeline(adapters);
export { PR_LIMITS } from './analyse.ts';
export type { Analysis, Mode } from './analyse.ts';
export { verdictOf } from './state.ts';
export type { AnalysisState, FunctionState, Screen, Stage, Verdict } from './state.ts';
export { loadGallery } from './steps.ts';
export type { Tools } from './tools.ts';
