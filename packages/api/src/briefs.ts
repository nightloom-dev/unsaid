// What the pipeline tells the server about one pull request: functions, behaviour groups, the PR text, and labels.
import { z } from 'zod';
import type { ChangeKind, Example, Group, Outcome, Param, PrRef } from '../../core/src/index.ts';

/** Size caps of every request. A value past one of them is answered with `too-large`. */
export const LIMITS = {
  /** Functions in one plan request. */
  functions: 6,
  /** Lines of one side's source text of one function. */
  linesPerSide: 200,
  /** Characters of one side's source text of one function. */
  charsPerSide: 16000,
  /** Title, body and commit messages together. */
  prTextChars: 6000,
  commits: 50,
  params: 16,
  /** Groups in one labels request (all functions of the PR). */
  labelGroups: 40,
  /** Groups in one screen request (one function). */
  screenGroups: 20,
  /** Characters of the JSON text of one group's minimal example. */
  exampleChars: 8000,
  holds: 12,
  /** Characters of an id, a path or a short name. */
  idChars: 300,
} as const;

const L = LIMITS;
const short = z.string().max(L.idChars);
const line = z.string().max(200);
const sha = z.string().regex(/^[0-9a-f]{40}$/, 'expected a full lowercase commit SHA');
/** An owner or repository name on GitHub. */
export const nameSchema = z
  .string()
  .regex(/^[A-Za-z0-9_.-]{1,100}$/)
  .refine((text) => text !== '.' && text !== '..', 'not a GitHub name');

export const shaSchema = sha;

export const prRefSchema: z.ZodType<PrRef> = z.strictObject({
  owner: nameSchema,
  repo: nameSchema,
  number: z.int().min(1).max(Number.MAX_SAFE_INTEGER),
});

const CHANGE_KINDS = [
  'now-throws',
  'no-longer-throws',
  'error-changed',
  'type-changed',
  'length-changed',
  'order-changed',
  'number-changed',
  'text-changed',
  'value-changed',
  'timeout-changed',
] as const satisfies readonly ChangeKind[];

const CANNOT_RUN_CODES = [
  'added',
  'removed',
  'unsupported-param',
  'node-builtin',
  'import-unresolved',
  'network',
  'dom',
  'file-system',
  'database',
  'hidden-state',
  'eval',
  'build-failed',
  'too-large',
  'limit',
] as const;

// Annotated with the core's types, so a new kind of outcome or a new code in the core fails to compile here.
const outcomeSchema: z.ZodType<Outcome> = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('return'), value: z.json() }),
  z.strictObject({ kind: z.literal('throw'), name: line, message: z.string().max(2000) }),
  z.strictObject({ kind: z.literal('timeout') }),
  z.strictObject({
    kind: z.literal('blocked'),
    reason: z.strictObject({ code: z.enum(CANNOT_RUN_CODES), detail: line }),
  }),
]);

const exampleSchema: z.ZodType<Example> = z.strictObject({
  args: z.array(z.json()).max(L.params),
  old: outcomeSchema,
  new: outcomeSchema,
  specIds: z.array(short).max(L.params),
});

/** One parameter as the model sees it: `kind` is the top-level kind of the core's `TypeShape`. */
export type ParamBrief = Pick<Param, 'name' | 'typeText' | 'optional'> & { kind: Param['shape']['kind'] };

const TYPE_KINDS = [
  'string',
  'number',
  'boolean',
  'bigint',
  'date',
  'null',
  'undefined',
  'literal',
  'enum',
  'array',
  'tuple',
  'object',
  'union',
  'bytes',
  'map',
  'set',
  'unknown',
  'unsupported',
] as const satisfies readonly ParamBrief['kind'][];

const paramBriefSchema: z.ZodType<ParamBrief> = z.strictObject({
  name: z.string().min(1).max(100),
  typeText: line,
  optional: z.boolean(),
  kind: z.enum(TYPE_KINDS),
});

const sourceText = z
  .string()
  .max(L.charsPerSide)
  .refine((text) => text.split('\n').length <= L.linesPerSide, {
    message: `more than ${L.linesPerSide} lines`,
    params: { tooLarge: true },
  });

/** One changed function as the model sees it. `id` is the `FunctionPair.id`. */
export const functionBriefSchema = z.strictObject({
  id: short.min(1),
  name: z.string().min(1).max(200),
  path: short.min(1),
  params: z.array(paramBriefSchema).max(L.params),
  oldText: sourceText,
  newText: sourceText,
});
export type FunctionBrief = z.infer<typeof functionBriefSchema>;

/** One behaviour group as the model sees it: the `Group` without its extra examples. */
export type GroupBrief = Pick<Group, 'id' | 'functionId' | 'kind' | 'path' | 'count' | 'minimal' | 'holds'>;

export const groupBriefSchema: z.ZodType<GroupBrief> = z.strictObject({
  id: short.min(1),
  functionId: short.min(1),
  kind: z.enum(CHANGE_KINDS),
  path: line,
  count: z.int().min(1),
  minimal: exampleSchema.refine((example) => JSON.stringify(example).length <= L.exampleChars, {
    message: `minimal example over ${L.exampleChars} characters`,
    params: { tooLarge: true },
  }),
  holds: z.array(line).max(L.holds),
});

/** The words of the pull request the labels are checked against. Commits oldest first, as in `PrSnapshot`. */
export const prTextSchema = z
  .strictObject({
    title: z.string().max(L.prTextChars),
    body: z.string().max(L.prTextChars),
    commits: z.array(z.strictObject({ sha, message: z.string().max(L.prTextChars) })).max(L.commits),
  })
  .refine(
    (text) => text.title.length + text.body.length + text.commits.reduce((sum, c) => sum + c.message.length, 0) <= L.prTextChars,
    { message: `PR text over ${L.prTextChars} characters`, params: { tooLarge: true } },
  );
export type PrText = z.infer<typeof prTextSchema>;

/**
 * The model's verdict on one group, after the mechanical check: `quote` is an exact substring of the field named by
 * `source` (of commit `commitSha` for `commit`); `described` always has a quote; `quote` and `source` are null together.
 */
export const labelSchema = z
  .strictObject({
    groupId: short.min(1),
    label: z.enum(['described', 'unsaid']),
    stance: z.enum(['mentions', 'denies', 'none']),
    quote: z.string().min(1).max(L.prTextChars).nullable(),
    source: z.enum(['title', 'body', 'commit']).nullable(),
    commitSha: sha.optional(),
  })
  .refine(
    (l) =>
      (l.quote === null) === (l.source === null) &&
      (l.label === 'unsaid' || l.quote !== null) &&
      (l.source === 'commit') === (l.commitSha !== undefined),
    'quote, source and commitSha do not fit together',
  );
export type Label = z.infer<typeof labelSchema>;
