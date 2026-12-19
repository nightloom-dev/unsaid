import { decode } from '../../../codec/src/index.ts';
import { describe, expect, it } from 'vitest';
import { planInputs } from '../domains/index.ts';
import { Cut, ENV, localExecutor } from '../fixtures/index.ts';
import type { Local } from '../fixtures/index.ts';
import type { FunctionPair, Param } from '../functions.ts';
import type { Progress } from '../run.ts';
import { run } from './index.ts';

const now = (): number => 0;
const pairOf = (params: Param[], literals: FunctionPair['literals'] = { numbers: [], strings: [] }): FunctionPair => ({
  id: 'src/a.ts#f',
  name: 'f',
  old: { path: 'src/a.ts', exportName: 'f' },
  new: { path: 'src/a.ts', exportName: 'f' },
  tier: 1,
  async: false,
  params,
  oldText: '',
  newText: '',
  literals,
});
const number = pairOf([{ name: 'n', shape: { kind: 'number' }, optional: false, typeText: 'number' }], { numbers: [100], strings: [] });
const text = pairOf([{ name: 's', shape: { kind: 'string' }, optional: false, typeText: 'string' }], { numbers: [], strings: ['"'] });
const list = pairOf([{ name: 'list', shape: { kind: 'array', element: { kind: 'number' } }, optional: false, typeText: 'number[]' }]);

const runLocal = (pair: FunctionPair, old: Local, next: Local, log: string[] = []) =>
  run(pair, planInputs(pair), localExecutor(old, next, log), { now });

describe('run', () => {
  it('shrinks each group to a minimal input (AC-12)', async () => {
    const above = await runLocal(number, (n: number) => Math.min(n, 100), (n: number) => n);
    expect(above.groups.map((g) => [g.kind, g.path, decode(g.minimal.args[0] ?? null)])).toStrictEqual([['number-changed', '$', 101]]);

    const odd = (s: string): boolean => s.split('"').length % 2 === 0;
    const quotes = await runLocal(text, (s: string) => s, (s: string) => (odd(s) ? `${s}"` : s));
    expect(quotes.groups.map((g) => [g.kind, decode(g.minimal.args[0] ?? null)])).toStrictEqual([['text-changed', '"']]);
    expect(quotes.groups[0]?.holds).toStrictEqual(['s has an odd count of "']);
  });

  it('makes one group per unrelated change, and the counts add up (AC-13)', async () => {
    const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
    const rounds = (xs: number[]): number => (xs.length === 0 ? 0 : Math.round(sum(xs) / xs.length));
    const truncates = (xs: number[]): number => {
      if (xs.length === 0) throw new RangeError('empty list');
      return Math.trunc(sum(xs) / xs.length);
    };
    const report = await runLocal(list, rounds, truncates);
    expect(report.status).toBe('ran');
    expect(report.groups.map((g) => [g.kind, g.path])).toStrictEqual([
      ['number-changed', '$'],
      ['now-throws', '$'],
    ]);
    expect(report.groups[1]?.count).toBe(1);
    expect(report.groups[1]?.minimal.args).toStrictEqual([[]]);
    expect(report.inputsRun - report.agreed).toBe(report.groups.reduce((total, g) => total + g.count, 0));
    expect([report.env, report.seed]).toStrictEqual([ENV, planInputs(list).seed]);
  });

  it('is the same on every run, reports progress, and never sends more than a batch per call', async () => {
    const log: string[] = [];
    const progress: Progress[] = [];
    const old = (n: number): number => Math.round(n);
    const next = (n: number): number => Math.trunc(n);
    const exec = localExecutor(old, next, log);
    const first = await run(number, planInputs(number), exec, { now, budget: { batchSize: 7 }, onProgress: (p) => progress.push(p) });
    expect(await runLocal(number, old, next)).toStrictEqual(await runLocal(number, old, next));
    expect(log.every((line) => line.split('|').length <= 7)).toBe(true);
    expect(progress.at(-1)).toStrictEqual({
      functionId: 'src/a.ts#f',
      inputsRun: first.inputsRun,
      inputsPlanned: first.inputsRun,
      diverged: first.inputsRun - first.agreed,
      groups: first.groups.length,
    });
    expect(progress.every((p, i) => i === 0 || p.inputsRun > (progress[i - 1]?.inputsRun ?? 0))).toBe(true);
  });

  it('does not run a pair that cannot run, and turns a blocked call into "cannot run"', async () => {
    const log: string[] = [];
    const reason = { code: 'removed', detail: 'the function exists only in the old version' } as const;
    const removed = await runLocal({ ...number, cannotRun: reason }, Math.abs, Math.abs, log);
    expect([removed.status, removed.cannotRun, removed.env, removed.inputsRun, log]).toStrictEqual(['cannot-run', reason, null, 0, []]);

    const network = { code: 'network', detail: 'fetch' } as const;
    const reaching = (n: number): number => {
      if (n > 50) throw new Cut(network);
      return n;
    };
    const blocked = await runLocal(number, (n: number) => n, reaching);
    expect([blocked.status, blocked.cannotRun, blocked.groups, blocked.env]).toStrictEqual(['cannot-run', network, [], ENV]);
  });

  it('stops at the input budget', async () => {
    const report = await run(number, planInputs(number), localExecutor(Math.abs, Math.abs), { now, budget: { maxInputs: 30 } });
    expect([report.inputsRun, report.agreed, report.groups]).toStrictEqual([30, 30, []]);
  });
});
