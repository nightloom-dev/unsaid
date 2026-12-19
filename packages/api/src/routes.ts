// Requests and answers of the server routes, the error envelope, and the events of the streamed screen.
import { z } from 'zod';
import { generatorSpecSchema } from '../../core/src/index.ts';
import type { ParamPlan } from '../../core/src/index.ts';
import {
  functionBriefSchema,
  groupBriefSchema,
  labelSchema,
  LIMITS,
  nameSchema,
  prRefSchema,
  prTextSchema,
  shaSchema,
} from './briefs.ts';

/** Every analysis request names the pull request and its head commit: both are part of the step key. */
const analysis = { pr: prRefSchema, headSha: shaSchema };

/** `POST /api/analysis/plan`: model step 1, input generators for each function. */
export const planRequestSchema = z.strictObject({
  ...analysis,
  functions: z.array(functionBriefSchema).min(1).max(LIMITS.functions),
});
export type PlanRequest = z.infer<typeof planRequestSchema>;

const paramPlanSchema: z.ZodType<ParamPlan> = z.strictObject({
  param: z.string().min(1).max(100),
  specs: z.array(
    z.strictObject({ id: z.string().min(1).max(100), source: z.enum(['type', 'literal', 'model']), spec: generatorSpecSchema }),
  ),
});

/** `plans[i]` holds the model's proposals for `functions[i]`, every spec already valid and `source: 'model'`. Empty when the model had none or failed. */
export const planResponseSchema = z.strictObject({ plans: z.array(z.array(paramPlanSchema)), cached: z.boolean() });
export type PlanResponse = z.infer<typeof planResponseSchema>;

/** `POST /api/analysis/labels`: model step 2, described or unsaid for every group of the pull request. */
export const labelsRequestSchema = z.strictObject({
  ...analysis,
  text: prTextSchema,
  groups: z.array(groupBriefSchema).min(1).max(LIMITS.labelGroups),
});
export type LabelsRequest = z.infer<typeof labelsRequestSchema>;

/** At most one label per group. A group without one is "not checked" (the model failed, or said nothing about it). */
export const labelsResponseSchema = z.strictObject({ labels: z.array(labelSchema), cached: z.boolean() });
export type LabelsResponse = z.infer<typeof labelsResponseSchema>;

/** `POST /api/analysis/screen`: model step 3, the OpenUI Lang screen of one function, streamed as `text/event-stream`. */
export const screenRequestSchema = z.strictObject({
  ...analysis,
  fn: functionBriefSchema,
  groups: z.array(groupBriefSchema).max(LIMITS.screenGroups),
});
export type ScreenRequest = z.infer<typeof screenRequestSchema>;

const errorCodeSchema = z.enum([
  'bad-request',
  'forbidden-origin',
  'not-found',
  'method-not-allowed',
  'too-large',
  'allowance-spent',
  'upstream',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** The router's own codes and the analysis codes, with their HTTP status. */
export const ERROR_STATUS: Record<ErrorCode, number> = {
  'bad-request': 400,
  'forbidden-origin': 403,
  'not-found': 404,
  'method-not-allowed': 405,
  'too-large': 413,
  'allowance-spent': 429,
  upstream: 502,
};

/** The body of every answer that is not a success. `message` is ours, never text from the model or from GitHub. */
export const errorBodySchema = z.strictObject({
  error: z.strictObject({ code: errorCodeSchema, message: z.string() }),
});
export type ErrorBody = z.infer<typeof errorBodySchema>;

/**
 * One event of the screen stream. On the wire: `event: <type>\ndata: <the event as JSON>\n\n`.
 * `delta` appends text; `reset` drops everything received so far (a retry or the default screen follows);
 * `done` ends a stream that delivered a program, `source` says who wrote it; `error` ends a stream that could not.
 */
export const screenEventSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('delta'), text: z.string() }),
  z.strictObject({ type: z.literal('reset') }),
  z.strictObject({ type: z.literal('done'), cached: z.boolean(), source: z.enum(['model', 'default']) }),
  z.strictObject({ type: z.literal('error'), error: errorBodySchema.shape.error }),
]);
export type ScreenEvent = z.infer<typeof screenEventSchema>;

/** `GET /api/health`. `model`: the model key is set. `allowance.left`: uncached pull requests the caller may still analyse today. */
export const healthSchema = z.strictObject({
  ok: z.literal(true),
  engine: z.string(),
  model: z.boolean(),
  allowance: z.strictObject({ left: z.int().min(0) }),
});
export type Health = z.infer<typeof healthSchema>;

/** Path parameters of `GET /api/github/pulls/:owner/:repo/:number`. The answer is GitHub's JSON as is. */
export const pullsProxySchema = prRefSchema;

/** Path parameters of `GET /api/github/compare/:owner/:repo/:base...:head`, both full SHAs. The answer is GitHub's JSON as is. */
export const compareProxySchema = z.strictObject({
  owner: nameSchema,
  repo: nameSchema,
  base: shaSchema,
  head: shaSchema,
});
