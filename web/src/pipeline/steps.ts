// Where the three model steps come from: the server (live), or a recorded gallery file (no /api at all, INV-8).
import {
  errorBodySchema,
  galleryFileSchema,
  galleryIndexSchema,
  labelsResponseSchema,
  planResponseSchema,
  screenEventSchema,
  stepAnswerSchemas,
  stepKey,
} from '@unsaid/api';
import type { ErrorCode, GalleryFile, GalleryTile, ScreenEvent, Step, StepAnswer, StepRequests } from '@unsaid/api';

/** A step the server refused or could not answer. The analysis goes on without it. */
export class StepError extends Error {
  code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface Steps {
  /** The answer, or null when there is none (the gallery file lacks it). Throws `StepError` when the server refuses. */
  plan(request: StepRequests['plan']): Promise<StepAnswer<'plan'> | null>;
  labels(request: StepRequests['labels']): Promise<StepAnswer<'labels'> | null>;
  /** The screen events. Nothing at all when there is no answer. */
  screen(request: StepRequests['screen']): AsyncIterable<ScreenEvent>;
  /** Keeps a step answer the pipeline used, under its step key: what a gallery file holds. */
  keep<S extends Step>(step: S, request: StepRequests[S], answer: StepAnswer<S>): Promise<void>;
  /** The answers kept so far. */
  kept(): Record<string, unknown>;
}

const PATHS: Record<Step, string> = { plan: '/api/analysis/plan', labels: '/api/analysis/labels', screen: '/api/analysis/screen' };

/** The server's events, frame by frame: `event: <type>` and `data: <JSON>`, frames apart by a blank line. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ScreenEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    for (let end = buffer.indexOf('\n\n'); end >= 0; end = buffer.indexOf('\n\n')) {
      const data = buffer.slice(0, end).split('\n').find((line) => line.startsWith('data: '));
      buffer = buffer.slice(end + 2);
      if (data) yield screenEventSchema.parse(JSON.parse(data.slice('data: '.length)));
    }
  }
}

function keeper() {
  const answers: Record<string, unknown> = {};
  return {
    keep: async <S extends Step>(step: S, request: StepRequests[S], answer: StepAnswer<S>) => {
      answers[await stepKey(step, request)] = answer;
    },
    kept: () => ({ ...answers }),
  };
}

/** The server. Same-origin POSTs; the browser sends our Origin, which the server checks. */
export function liveSteps(fetcher: typeof fetch, signal: AbortSignal): Steps {
  async function post(step: Step, request: unknown): Promise<Response> {
    const response = await fetcher(PATHS[step], {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    });
    if (response.ok) return response;
    const error = errorBodySchema.safeParse(await response.json().catch(() => null));
    throw error.success
      ? new StepError(error.data.error.code, error.data.error.message)
      : new StepError('upstream', `${PATHS[step]} answered ${response.status}`);
  }
  return {
    // Without `cached`: the answer as a gallery file stores it.
    plan: async (request) => ({ plans: planResponseSchema.parse(await (await post('plan', request)).json()).plans }),
    labels: async (request) => ({ labels: labelsResponseSchema.parse(await (await post('labels', request)).json()).labels }),
    async *screen(request) {
      const response = await post('screen', request);
      if (response.body) yield* readEvents(response.body);
    },
    ...keeper(),
  };
}

/** A recorded gallery file: every answer is looked up by its step key. A missing or stale one counts as none. */
export function gallerySteps(file: GalleryFile): Steps {
  async function find<S extends Step>(step: S, request: StepRequests[S]): Promise<StepAnswer<S> | null> {
    const parsed = stepAnswerSchemas[step].safeParse(file.steps[await stepKey(step, request)]);
    return parsed.success ? (parsed.data as StepAnswer<S>) : null;
  }
  return {
    plan: (request) => find('plan', request),
    labels: (request) => find('labels', request),
    async *screen(request) {
      const answer = await find('screen', request);
      if (!answer) return;
      yield { type: 'delta', text: answer.text };
      yield { type: 'done', cached: true, source: 'model' };
    },
    ...keeper(),
  };
}

/** `web/public/gallery/<slug>.json`, checked. A static file: no /api. */
export async function loadGallery(slug: string, fetcher: typeof fetch = fetch): Promise<GalleryFile> {
  const response = await fetcher(`/gallery/${encodeURIComponent(slug)}.json`);
  if (!response.ok) throw new Error(`The gallery file ${slug} answered ${response.status}`);
  return galleryFileSchema.parse(await response.json());
}

/**
 * `web/public/gallery/_index.json`, checked: the landing's tiles. No file is an empty gallery, never an error; a dev
 * server answers a missing file with its HTML page, which is no index either.
 */
export async function loadGalleryIndex(fetcher: typeof fetch = fetch): Promise<GalleryTile[]> {
  const response = await fetcher('/gallery/_index.json').catch(() => null);
  const json: unknown = response?.ok ? await response.json().catch(() => null) : null;
  if (json === null) return [];
  return galleryIndexSchema.parse(json);
}
