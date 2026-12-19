/** The only entry of the pipeline: one analysis from a pull request to its verdict, for the screens. */
import { adapters } from './adapters.ts';
import { createPipeline } from './analyse.ts';

/** Starts an analysis: `'live'` asks GitHub and the server; `{ gallery }` reads a recorded file and makes no /api call. */
export const start = createPipeline(adapters);
export { PR_LIMITS } from './analyse.ts';
export type { Analysis, Mode } from './analyse.ts';
export { verdictOf } from './state.ts';
export type { AnalysisState, FunctionState, Screen, Stage, Verdict } from './state.ts';
export { loadGallery, loadGalleryIndex } from './steps.ts';
export { functionBrief, groupBriefs } from './briefs.ts';
// The one pull request link parser, for the screens, which reach the GitHub module only through here.
export { parsePrUrl } from '../github/index.ts';
export type { Tools } from './tools.ts';
export type { GalleryTile } from '@unsaid/api';
