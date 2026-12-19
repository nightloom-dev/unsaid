// What the server keeps between requests: step answers (the memo) and the daily allowance. Both sit on one small
// port. Production uses Vercel Runtime Cache through getCache(), which is itself in memory outside Vercel; tests give a Map.
import type { RuntimeCache } from '@vercel/functions';
import { stepAnswerSchemas, stepKey } from '../../../packages/api/src/index.ts';
import type { Step, StepAnswer, StepRequests } from '../../../packages/api/src/index.ts';

export type Store = Pick<RuntimeCache, 'get' | 'set'>;

/** A remembered answer to this exact step request, or null. A stored value that no longer parses counts as none. */
export async function recall<S extends Step>(store: Store, step: S, request: StepRequests[S]): Promise<StepAnswer<S> | null> {
  const parsed = stepAnswerSchemas[step].safeParse(await store.get(await stepKey(step, request)));
  return parsed.success ? (parsed.data as StepAnswer<S>) : null;
}

/** Keeps a model answer that passed its checks. Fallback answers are not kept, so a later request may do better. */
export async function remember<S extends Step>(store: Store, step: S, request: StepRequests[S], answer: StepAnswer<S>): Promise<void> {
  await store.set(await stepKey(step, request), answer, { name: `${step} ${request.pr.owner}/${request.pr.repo}#${request.pr.number}` });
}

/** Distinct uncached PRs a day: per IP and for everyone. */
export interface Limits {
  perIp: number;
  all: number;
}

export function limitsFrom(env: Record<string, string | undefined>): Limits {
  const read = (value: string | undefined, fallback: number): number => {
    const n = Number(value);
    return value && Number.isInteger(n) && n >= 0 ? n : fallback;
  };
  return { perIp: read(env.DAILY_PR_LIMIT_IP, 5), all: read(env.DAILY_PR_LIMIT_ALL, 100) };
}

const TWO_DAYS_S = 2 * 24 * 60 * 60;

/** The PRs already charged today under one key. */
async function charged(store: Store, key: string): Promise<string[]> {
  const value = await store.get(key);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

const keys = (ip: string, now: Date) => {
  const day = now.toISOString().slice(0, 10);
  return { mine: `allowance ${day} ip ${ip}`, all: `allowance ${day} all` };
};

/** How many more new PRs this IP may analyse today. */
export async function allowanceLeft(store: Store, limits: Limits, ip: string, now: Date): Promise<number> {
  const { mine, all } = keys(ip, now);
  const [own, everyone] = await Promise.all([charged(store, mine), charged(store, all)]);
  return Math.max(0, Math.min(limits.perIp - own.length, limits.all - everyone.length));
}

/**
 * Charges one PR to the IP and to the day before a model call. A PR is charged once a day; its other steps are free.
 * False when a limit is reached.
 * ponytail: read-modify-write, so two requests at the same instant can both pass the last slot. The hard stop is the
 * provider's monthly spend limit; an atomic counter (Redis INCR) if that ever matters.
 */
export async function charge(store: Store, limits: Limits, ip: string, pr: string, now: Date): Promise<boolean> {
  const { mine, all } = keys(ip, now);
  const [own, everyone] = await Promise.all([charged(store, mine), charged(store, all)]);
  if (own.includes(pr)) return true;
  if (own.length >= limits.perIp || (!everyone.includes(pr) && everyone.length >= limits.all)) return false;
  await Promise.all([
    store.set(mine, [...own, pr], { ttl: TWO_DAYS_S }),
    everyone.includes(pr) ? null : store.set(all, [...everyone, pr], { ttl: TWO_DAYS_S }),
  ]);
  return true;
}
