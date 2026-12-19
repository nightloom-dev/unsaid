/** The only entry of `@unsaid/screen`: the OpenUI library without React, its tools, the step 3 prompt, lint and the default screen. */
export { controls, groupViews, library, ROOT, views } from './views.ts';
export type { ViewName, ViewProps } from './views.ts';
export {
  groupArgsSchema,
  groupMutationArgsSchema,
  isGroupResult,
  isProbeResult,
  MUTATION_TOOLS,
  probeArgsSchema,
  QUERY_TOOLS,
  toolSpecs,
} from './tools.ts';
export type { GroupToolResult, ProbeToolResult } from './tools.ts';
export { dataBlock, promptFor, screenSystemPrompt } from './prompt.ts';
export { lint, MAX_TEXT } from './lint.ts';
export type { Known, LintResult } from './lint.ts';
export { defaultScreen } from './default.ts';
