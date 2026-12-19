// The step key the server cache and the gallery share, the recorded answer of each step, and the gallery file format.
import { z } from 'zod';
import type { PrSnapshot } from '../../core/src/index.ts';
import { prRefSchema, shaSchema } from './briefs.ts';
import { labelsResponseSchema, planResponseSchema } from './routes.ts';
import type { LabelsRequest, PlanRequest, ScreenRequest } from './routes.ts';

/** Changes when the engine, the prompts or the screen library change in a way that makes recorded steps stale. Part of every step key. */
export const ENGINE_VERSION = 'unsaid-2026-12-19';

/** The request of each model step. */
export interface StepRequests {
  plan: PlanRequest;
  labels: LabelsRequest;
  screen: ScreenRequest;
}
export type Step = keyof StepRequests;

/** What is stored for one step, in the server cache and in a gallery file: the answer without `cached`, the screen as its final text. */
export const stepAnswerSchemas = {
  plan: planResponseSchema.pick({ plans: true }),
  labels: labelsResponseSchema.pick({ labels: true }),
  screen: z.strictObject({ text: z.string().min(1) }),
};
export type StepAnswer<S extends Step> = z.infer<(typeof stepAnswerSchemas)[S]>;

/** JSON with object keys sorted at every level and `undefined` fields left out, so equal values give equal text. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries: [string, unknown][] = Object.entries(value);
    const fields = entries
      .filter(([, field]) => field !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, field]) => `${JSON.stringify(key)}:${canonicalJson(field)}`);
    return `{${fields.join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * The key of one model step: SHA-256 (lowercase hex) of the canonical JSON of the engine version, the step and its
 * request. The request holds the pull request and its head SHA. Browser and server compute it the same way.
 */
export async function stepKey<S extends Step>(step: S, request: StepRequests[S]): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson({ engine: ENGINE_VERSION, step, request }));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const prSnapshotSchema: z.ZodType<PrSnapshot> = z.strictObject({
  ref: prRefSchema,
  url: z.url(),
  title: z.string(),
  body: z.string(),
  author: z.string(),
  merged: z.boolean(),
  oldSha: shaSchema,
  newSha: shaSchema,
  commits: z.array(z.strictObject({ sha: shaSchema, message: z.string() })),
  files: z.array(
    z.strictObject({
      path: z.string().min(1),
      previousPath: z.string().min(1).optional(),
      status: z.enum(['added', 'removed', 'modified', 'renamed', 'copied', 'changed', 'unchanged']),
    }),
  ),
});

const slugSchema = z.string().regex(/^[a-z0-9-]{1,60}$/);

/**
 * `web/public/gallery/<slug>.json`: one hero pull request with pinned SHAs and the recorded model steps.
 * `steps` maps a `stepKey` to that step's `StepAnswer`; the pipeline validates an entry with `stepAnswerSchemas` when it reads it.
 */
export const galleryFileSchema = z.strictObject({
  slug: slugSchema,
  snapshot: prSnapshotSchema,
  recordedAt: z.iso.datetime(),
  /** The model id that answered the recorded steps. */
  model: z.string().min(1),
  /** `ENGINE_VERSION` at recording time. */
  engine: z.string().min(1),
  steps: z.record(z.string().regex(/^[0-9a-f]{64}$/), z.json()),
});
export type GalleryFile = z.infer<typeof galleryFileSchema>;

const count = z.int().nonnegative();

/** One landing tile: a gallery hero and the verdict of the run it was recorded from (the page runs it again live). */
export const galleryTileSchema = z.strictObject({
  slug: slugSchema,
  ref: prRefSchema,
  title: z.string(),
  author: z.string(),
  /** The function the tile leads with. */
  fn: z.string().min(1),
  verdict: z.strictObject({ changes: count, described: count, unsaid: count }),
});
export type GalleryTile = z.infer<typeof galleryTileSchema>;

/** `web/public/gallery/_index.json` (no slug has an underscore): the tiles in gallery order, written by `scripts/record-gallery`. */
export const galleryIndexSchema = z.array(galleryTileSchema);

/**
 * What a recorder downloads from the app with `?record` once the verdict is in, and `scripts/record-gallery` reads:
 * the snapshot, the step answers of the run (`recording()`), the verdict and the function the tile leads with.
 */
export const recordingSchema = z.strictObject({
  snapshot: prSnapshotSchema,
  steps: galleryFileSchema.shape.steps,
  verdict: z.looseObject({ changes: count, described: count, unsaid: count }),
  fn: z.string().min(1),
});
export type Recording = z.infer<typeof recordingSchema>;

/** `scripts/record-gallery`: the gallery file and the landing tile of one recording. */
export function galleryFromRecording(
  slug: string,
  recording: unknown,
  { model, recordedAt }: { model: string; recordedAt: string },
): { file: GalleryFile; tile: GalleryTile } {
  const { snapshot, steps, verdict, fn } = recordingSchema.parse(recording);
  const { changes, described, unsaid } = verdict;
  return {
    file: galleryFileSchema.parse({ slug, snapshot, recordedAt, model, engine: ENGINE_VERSION, steps }),
    tile: galleryTileSchema.parse({ slug, ref: snapshot.ref, title: snapshot.title, author: snapshot.author, fn, verdict: { changes, described, unsaid } }),
  };
}
