import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { FN, GROUP, PR, SHA_A, SHA_B, TEXT } from './fixtures/briefs.ts';
import {
  compareProxySchema,
  errorBodySchema,
  functionBriefSchema,
  galleryFileSchema,
  groupBriefSchema,
  healthSchema,
  labelSchema,
  labelsRequestSchema,
  labelsResponseSchema,
  LIMITS,
  planRequestSchema,
  planResponseSchema,
  prRefSchema,
  prTextSchema,
  pullsProxySchema,
  screenEventSchema,
  screenRequestSchema,
  stepAnswerSchemas,
  stepKey,
} from './index.ts';

const LABEL = { groupId: GROUP.id, label: 'described', stance: 'mentions', quote: 'lookup table', source: 'body' } as const;
const SPEC = { id: 'amount:model:0', source: 'model', spec: { kind: 'float', min: 0, max: 1, decimals: 2 } } as const;

// Every schema with examples that must pass and examples that must not.
const cases: [string, z.ZodType, unknown[], unknown[]][] = [
  [
    'prRef',
    prRefSchema,
    [PR, { owner: 'a', repo: 'b.c-d_e', number: 1 }],
    [{ ...PR, number: 0 }, { ...PR, repo: '..' }, { ...PR, owner: 'a/b' }, { ...PR, extra: 1 }],
  ],
  [
    'functionBrief',
    functionBriefSchema,
    [FN, { ...FN, params: [], oldText: '' }],
    [
      { ...FN, id: '' },
      { ...FN, oldText: 'x\n'.repeat(LIMITS.linesPerSide) },
      { ...FN, params: [{ name: 'a', typeText: '', optional: false, kind: 'class' }] },
    ],
  ],
  [
    'groupBrief',
    groupBriefSchema,
    [GROUP, { ...GROUP, minimal: { ...GROUP.minimal, new: { kind: 'throw', name: 'RangeError', message: 'x' } } }],
    [
      { ...GROUP, kind: 'got-worse' },
      { ...GROUP, count: 0 },
      { ...GROUP, minimal: { ...GROUP.minimal, args: ['x'.repeat(LIMITS.exampleChars)] } },
      { ...GROUP, minimal: { ...GROUP.minimal, old: { kind: 'blocked', reason: { code: 'printer', detail: '' } } } },
    ],
  ],
  [
    'prText',
    prTextSchema,
    [TEXT, { title: '', body: '', commits: [] }],
    [{ ...TEXT, body: 'x'.repeat(LIMITS.prTextChars) }, { ...TEXT, commits: [{ sha: 'abc', message: '' }] }],
  ],
  [
    'label',
    labelSchema,
    [
      LABEL,
      { groupId: GROUP.id, label: 'unsaid', stance: 'none', quote: null, source: null },
      { ...LABEL, source: 'commit', commitSha: SHA_B },
    ],
    [
      { ...LABEL, quote: null },
      { groupId: GROUP.id, label: 'described', stance: 'none', quote: null, source: null },
      { ...LABEL, source: 'commit' },
      { ...LABEL, label: 'intended' },
    ],
  ],
  [
    'planRequest',
    planRequestSchema,
    [{ pr: PR, headSha: SHA_A, functions: [FN] }],
    [
      { pr: PR, headSha: SHA_A, functions: [] },
      { pr: PR, headSha: 'HEAD', functions: [FN] },
      { pr: PR, headSha: SHA_A, functions: Array(LIMITS.functions + 1).fill(FN) },
    ],
  ],
  [
    'planResponse',
    planResponseSchema,
    [{ plans: [[{ param: 'amount', specs: [SPEC] }], []], cached: false }],
    [
      { plans: [[{ param: 'amount', specs: [{ ...SPEC, spec: { kind: 'float', min: 2, max: 1, decimals: 2 } }] }]], cached: false },
      { plans: [] },
    ],
  ],
  [
    'labelsRequest',
    labelsRequestSchema,
    [{ pr: PR, headSha: SHA_A, text: TEXT, groups: [GROUP] }],
    [
      { pr: PR, headSha: SHA_A, text: TEXT, groups: [] },
      { pr: PR, headSha: SHA_A, groups: [GROUP] },
    ],
  ],
  ['labelsResponse', labelsResponseSchema, [{ labels: [LABEL], cached: true }], [{ labels: [{ ...LABEL, quote: '' }], cached: true }]],
  [
    'screenRequest',
    screenRequestSchema,
    [{ pr: PR, headSha: SHA_A, fn: FN, groups: [GROUP] }, { pr: PR, headSha: SHA_A, fn: FN, groups: [] }],
    [{ pr: PR, headSha: SHA_A, fn: FN, groups: Array(LIMITS.screenGroups + 1).fill(GROUP) }],
  ],
  [
    'screenEvent',
    screenEventSchema,
    [
      { type: 'delta', text: 'root = ' },
      { type: 'reset' },
      { type: 'done', cached: false, source: 'default' },
      { type: 'error', error: { code: 'upstream', message: 'x' } },
    ],
    [{ type: 'delta' }, { type: 'done', cached: false }, { type: 'progress' }],
  ],
  [
    'errorBody',
    errorBodySchema,
    [{ error: { code: 'allowance-spent', message: 'Spent for today' } }],
    [{ error: { code: 'teapot', message: '' } }, { code: 'bad-request' }],
  ],
  [
    'health',
    healthSchema,
    [{ ok: true, engine: 'e', model: false, allowance: { left: 5 } }],
    [{ ok: true, engine: 'e', model: false, allowance: { left: -1 } }, { ok: true, model: true }],
  ],
  ['pullsProxy', pullsProxySchema, [PR], [{ ...PR, number: -2 }]],
  [
    'compareProxy',
    compareProxySchema,
    [{ owner: 'a', repo: 'b', base: SHA_A, head: SHA_B }],
    [{ owner: 'a', repo: 'b', base: 'main', head: SHA_B }],
  ],
  ['screenAnswer', stepAnswerSchemas.screen, [{ text: 'root = Note("x")' }], [{ text: '' }, { text: 'x', cached: true }]],
];

describe('schemas', () => {
  for (const [name, schema, valid, invalid] of cases) {
    it(`${name}: accepts the valid examples and rejects the others`, () => {
      for (const value of valid) expect(schema.safeParse(value).error).toBeUndefined();
      for (const value of invalid) expect(schema.safeParse(value).success).toBe(false);
    });
  }

  it('marks a size cap as too_big or as a custom issue with tooLarge', () => {
    const tooMany = planRequestSchema.safeParse({ pr: PR, headSha: SHA_A, functions: Array(7).fill(FN) });
    expect(tooMany.error?.issues[0]?.code).toBe('too_big');
    const tooLong = functionBriefSchema.safeParse({ ...FN, newText: 'x\n'.repeat(LIMITS.linesPerSide) });
    expect(tooLong.error?.issues[0]).toMatchObject({ code: 'custom', params: { tooLarge: true } });
  });
});

describe('galleryFile', () => {
  const snapshot = {
    ref: PR,
    url: 'https://github.com/cross-org/image/pull/74',
    title: TEXT.title,
    body: TEXT.body,
    author: 'agent',
    merged: true,
    oldSha: SHA_A,
    newSha: SHA_B,
    commits: TEXT.commits,
    files: [{ path: FN.path, status: 'modified' }],
  };
  const file = { slug: 'cross-org-image-74', snapshot, recordedAt: '2026-12-19T12:00:00Z', model: 'm', engine: 'e', steps: {} };

  it('accepts a recorded hero and rejects a bad slug, a short SHA or a step key that is not a hash', () => {
    expect(galleryFileSchema.safeParse({ ...file, steps: { ['f'.repeat(64)]: { text: 'x' } } }).error).toBeUndefined();
    expect(galleryFileSchema.safeParse({ ...file, slug: 'Cross Org' }).success).toBe(false);
    expect(galleryFileSchema.safeParse({ ...file, snapshot: { ...snapshot, oldSha: 'abc' } }).success).toBe(false);
    expect(galleryFileSchema.safeParse({ ...file, steps: { plan: {} } }).success).toBe(false);
  });
});

describe('stepKey', () => {
  const request = { pr: PR, headSha: SHA_A, fn: FN, groups: [GROUP] };

  it('is a SHA-256 hex digest that ignores key order and changes with the step or the input', async () => {
    const key = await stepKey('screen', request);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    const reordered = { groups: [GROUP], fn: FN, headSha: SHA_A, pr: { number: 74, repo: 'image', owner: 'cross-org' } };
    expect(await stepKey('screen', reordered)).toBe(key);
    expect(await stepKey('screen', { ...request, headSha: SHA_B })).not.toBe(key);
    expect(await stepKey('plan', { pr: PR, headSha: SHA_A, functions: [FN] })).not.toBe(key);
  });
});
