// The three analysis routes: validate, answer from the memo, charge the allowance, ask the model (two attempts),
// check its answer, and degrade per SPEC when nothing usable comes back. Model text never reaches an error.
import type { z } from 'zod';
import {
  ERROR_STATUS,
  labelsRequestSchema,
  planRequestSchema,
  screenRequestSchema,
} from '../../packages/api/src/index.ts';
import type { ErrorCode, PrRef, Step, StepAnswer, StepRequests } from '../../packages/api/src/index.ts';
import type { Model } from './model/index.ts';
import {
  eventStream,
  LABELS_SYSTEM,
  labelsFrom,
  labelsPrompt,
  labelsWireSchema,
  PLAN_SYSTEM,
  planPrompt,
  plansFrom,
  planWireSchema,
  screenEvents,
} from './steps/index.ts';
import { charge, recall, remember } from './store/index.ts';
import type { Limits, Store } from './store/index.ts';

export interface AnalysisDeps {
  /** null when no key is set: every step then degrades at once. */
  model: Model | null;
  store: Store;
  limits: Limits;
}

export function errorResponse(code: ErrorCode, message: string): Response {
  return Response.json({ error: { code, message } }, { status: ERROR_STATUS[code] });
}

/** The body checked against the route's schema, or the error answer: 413 for anything over a cap, else 400. */
async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return errorResponse('bad-request', 'The body is not JSON');
  }
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues;
  const tooLarge = issues.some((issue) => issue.code === 'too_big' || (issue.code === 'custom' && issue.params?.tooLarge === true));
  const [first] = issues;
  const where = first?.path.length ? `${first.path.join('.')}: ` : '';
  return errorResponse(tooLarge ? 'too-large' : 'bad-request', `${where}${first?.message ?? 'invalid body'}`);
}

const prName = (pr: PrRef) => `${pr.owner}/${pr.repo}#${pr.number}`;
const spent = () => errorResponse('allowance-spent', 'The daily allowance for new pull requests is spent. The gallery still works.');

/** The remembered answer; else, with a model, the allowance charge. Answers a Response only when the allowance is spent. */
async function gate<S extends Step>(deps: AnalysisDeps, step: S, request: StepRequests[S], ip: string): Promise<StepAnswer<S> | Response | null> {
  const hit = await recall(deps.store, step, request);
  if (hit) return hit;
  if (deps.model && !(await charge(deps.store, deps.limits, ip, prName(request.pr), new Date()))) return spent();
  return null;
}

/** One retry, per SPEC. Null when both attempts fail; the reason is logged, never answered. */
async function twice<T>(step: Step, attempt: () => Promise<T>): Promise<T | null> {
  for (let i = 0; i < 2; i += 1) {
    try {
      return await attempt();
    } catch (error) {
      console.error(`${step}: attempt ${i + 1} failed:`, error instanceof Error ? error.message : error);
    }
  }
  return null;
}

/** POST /api/analysis/plan. Degraded: no proposals, so the run uses code-derived inputs only. */
export async function plan(deps: AnalysisDeps, request: Request, ip: string): Promise<Response> {
  const body = await readBody(request, planRequestSchema);
  if (body instanceof Response) return body;
  const gated = await gate(deps, 'plan', body, ip);
  if (gated instanceof Response) return gated;
  if (gated) return Response.json({ ...gated, cached: true });
  const { model } = deps;
  const wire = model && (await twice('plan', () => model.json({ system: PLAN_SYSTEM, user: planPrompt(body), effort: 'low', schema: planWireSchema })));
  if (!wire) return Response.json({ plans: body.functions.map(() => []), cached: false });
  const answer = { plans: plansFrom(wire, body) };
  await remember(deps.store, 'plan', body, answer);
  return Response.json({ ...answer, cached: false });
}

/** POST /api/analysis/labels. Degraded: no labels, so every group shows as not checked. */
export async function labels(deps: AnalysisDeps, request: Request, ip: string): Promise<Response> {
  const body = await readBody(request, labelsRequestSchema);
  if (body instanceof Response) return body;
  const gated = await gate(deps, 'labels', body, ip);
  if (gated instanceof Response) return gated;
  if (gated) return Response.json({ ...gated, cached: true });
  const { model } = deps;
  const wire =
    model &&
    (await twice('labels', () => model.json({ system: LABELS_SYSTEM, user: labelsPrompt(body), effort: 'medium', schema: labelsWireSchema })));
  if (!wire) return Response.json({ labels: [], cached: false });
  const answer = { labels: labelsFrom(wire, body) };
  await remember(deps.store, 'labels', body, answer);
  return Response.json({ ...answer, cached: false });
}

/** POST /api/analysis/screen: text/event-stream of ScreenEvent. Degraded: the default screen. */
export async function screen(deps: AnalysisDeps, request: Request, ip: string): Promise<Response> {
  const body = await readBody(request, screenRequestSchema);
  if (body instanceof Response) return body;
  const gated = await gate(deps, 'screen', body, ip);
  if (gated instanceof Response) return gated;
  return eventStream(screenEvents(deps.model, body, gated?.text ?? null, (text) => remember(deps.store, 'screen', body, { text })));
}
