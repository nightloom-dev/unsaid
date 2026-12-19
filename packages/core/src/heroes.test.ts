import { decode, encode } from '../../codec/src/index.ts';
import type { Encoded } from '../../codec/src/index.ts';
import { describe, expect, it } from 'vitest';
import { HEROES, localExecutor, snapshotOf } from './fixtures/index.ts';
import type { Hero } from './fixtures/index.ts';
import { DEFAULT_BUDGET, discover, planInputs, run, sameOutcome } from './index.ts';
import type { ChangeKind, FunctionReport, GeneratorSpec, Group } from './index.ts';

/** The whole path on one hero, with code-derived inputs plus the given model specs: discover, plan, run with the default budget. */
async function analyse(hero: Hero, modelSpecs: GeneratorSpec[] = []): Promise<FunctionReport> {
  const pairs = await discover(snapshotOf([hero.path]), hero.read);
  expect(pairs).toHaveLength(1);
  const [pair] = pairs;
  if (pair === undefined) throw new Error('no pair');
  expect([pair.tier, pair.cannotRun]).toStrictEqual([1, undefined]);
  const proposed = modelSpecs.map((spec, i) => ({ param: pair.params[0]?.name ?? '', specs: [{ id: `m${i}`, source: 'model' as const, spec }] }));
  return run(pair, planInputs(pair, proposed), localExecutor(hero.old, hero.new), { now: () => 0 });
}

/** The group of this change; it ran within the default budget and its minimal input still shows the change. */
function found(report: FunctionReport, kind: ChangeKind, path: string): Group {
  expect(report.status).toBe('ran');
  expect(report.inputsRun).toBeLessThanOrEqual(DEFAULT_BUDGET.maxInputs);
  const change = report.groups.find((g) => g.kind === kind && g.path === path);
  if (change === undefined) throw new Error(`no ${kind} group at ${path}`);
  expect(sameOutcome(change.minimal.old, change.minimal.new)).toBe(false);
  return change;
}
const returned = (value: unknown) => ({ kind: 'return', value: encode(value) });
const args = (change: Group): unknown[] => change.minimal.args.map((arg: Encoded) => decode(arg));

describe('heroes, from types and literals alone', () => {
  it('H1: a CSV line with an odd count of quotes splits differently', async () => {
    const report = await analyse(HEROES.csv);
    const shorter = found(report, 'length-changed', '$');
    expect([args(shorter), shorter.minimal.old, shorter.minimal.new]).toStrictEqual([['",'], returned([',']), returned(['', ''])]);
    const moved = found(report, 'text-changed', '$[]');
    expect(String(args(moved)[0]).length).toBeLessThanOrEqual(4);
    expect(moved.holds).toStrictEqual(['line has an odd count of "']);
  });

  it('H2: brightness rounds instead of cutting the fraction off', async () => {
    const change = found(await analyse(HEROES.brightness), 'number-changed', '$[]');
    const [data, amount] = args(change);
    expect([data instanceof Uint8Array && data.length, Number.isInteger(amount)]).toStrictEqual([1, false]);
    expect(change.holds).toStrictEqual(['amount is not an integer']);
  });

  it('H3: currency formatting drops the cents for every amount', async () => {
    const report = await analyse(HEROES.currency);
    const change = found(report, 'text-changed', '$');
    expect([report.groups.length, change.count, report.agreed]).toStrictEqual([1, report.inputsRun, 0]);
    expect([args(change), change.minimal.old, change.minimal.new]).toStrictEqual([[0], returned('$0.00'), returned('$0')]);
  });

  it('H4: groups come out in another order', async () => {
    const change = found(await analyse(HEROES.group), 'order-changed', '$');
    const [rows] = args(change);
    expect(Array.isArray(rows) && rows.length).toBe(2);
  });

  it.fails('H5: an impossible date is not reached without a model proposal', async () => {
    found(await analyse(HEROES.date), 'value-changed', '$');
  });
});

describe('heroes that need a model proposal', () => {
  it('H5: with a `2024-MM-DD` template, a day the month does not have is Invalid Date on the old side and rolls over on the new', async () => {
    const day: GeneratorSpec = {
      kind: 'template',
      parts: [{ text: '2024-' }, { slot: { kind: 'integer', min: 1, max: 12 }, pad: 2 }, { text: '-' }, { slot: { kind: 'integer', min: 1, max: 31 }, pad: 2 }],
    };
    const change = found(await analyse(HEROES.date, [day]), 'value-changed', '$');
    expect([args(change), change.minimal.old, change.minimal.new]).toStrictEqual([
      ['2024-04-31'],
      returned(new Date(Number.NaN)),
      returned(new Date('2024-05-01T00:00:00.000Z')),
    ]);
  });
});
