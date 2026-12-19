// The tools a screen program calls: two queries that read run results, two mutations for the user's taps.
// The pipeline implements them (the Renderer's toolProvider); the views only see their results.
import type { ToolSpec } from '@openuidev/lang-core';
import { z } from 'zod';
import type { Group, Label, ProbeResult } from '../../api/src/index.ts';

/** `Query("group", {id})`. Arguments arrive from a program, so the pipeline checks them with this schema. */
export const groupArgsSchema = z.strictObject({ id: z.string() });
/** `Query("probe", {fn, args})`: `args` holds one encoded value per parameter, in order (`null` until a control is set). */
export const probeArgsSchema = z.strictObject({ fn: z.string(), args: z.array(z.json()) });
/** `Mutation("mark_intended", {group})` and `Mutation("flag", {group})`. */
export const groupMutationArgsSchema = z.strictObject({ group: z.string() });

/** What the `group` query returns: the group, its label (absent: not checked), and whether the user marked it intended. */
export type GroupToolResult = Group & { label?: Label; intended: boolean };
/** What the `probe` query returns: both outcomes of one input. */
export type ProbeToolResult = ProbeResult;

/** True when a `GroupQuery` prop holds the tool result, not yet the `{}` default. */
export function isGroupResult(value: unknown): value is GroupToolResult {
  return typeof value === 'object' && value !== null && 'minimal' in value && 'intended' in value;
}

/** True when a `ProbeQuery` prop holds the tool result, not yet the `{}` default. */
export function isProbeResult(value: unknown): value is ProbeToolResult {
  return typeof value === 'object' && value !== null && 'same' in value;
}

export const QUERY_TOOLS = ['group', 'probe'] as const;
export const MUTATION_TOOLS = ['mark_intended', 'flag'] as const;

const tool = (name: string, description: string, args: z.ZodType, readOnly: boolean): ToolSpec => ({
  name,
  description,
  inputSchema: z.toJSONSchema(args),
  outputSchema: { type: 'object' },
  annotations: { readOnlyHint: readOnly },
});

/** Tool descriptions for the prompt. */
export const toolSpecs: ToolSpec[] = [
  tool('group', 'One behaviour group of this function by its id: kind, place, count, minimal example, label.', groupArgsSchema, true),
  tool('probe', 'Runs both versions of the function on the console input. fn is the function id.', probeArgsSchema, true),
  tool('mark_intended', 'The user marks the group as an intended change.', groupMutationArgsSchema, false),
  tool('flag', 'Opens the flag sheet of the group: comment text and a test to copy.', groupMutationArgsSchema, false),
];
