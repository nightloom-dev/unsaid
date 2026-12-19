/**
 * @hero: the core's five hero fixtures end to end through the real bundler and the real sandbox, checked against the
 * engine's own in-process run of the same plan. Never in CI (INV-1): the CI command leaves `@hero` out.
 */
import { expect, test } from '@playwright/test';
import { HEROES, localExecutor, snapshotOf } from '../../packages/core/src/fixtures/index.ts';
import type { Hero } from '../../packages/core/src/fixtures/index.ts';
import { discover, planInputs, run } from '../../packages/core/src/index.ts';
import type { FunctionReport, GeneratorSpec } from '../../packages/core/src/index.ts';
import { openEngine, start } from './engine.ts';

/** The model proposal H5 needs (as in the core's own hero test): a `2024-MM-DD` day that may not exist. */
const DAY: GeneratorSpec = {
  kind: 'template',
  parts: [{ text: '2024-' }, { slot: { kind: 'integer', min: 1, max: 12 }, pad: 2 }, { text: '-' }, { slot: { kind: 'integer', min: 1, max: 31 }, pad: 2 }],
};

/** What must be the same on both executors: the counts, and every group with its minimal example. */
const summary = (report: FunctionReport) => ({
  status: report.status,
  cannotRun: report.cannotRun,
  inputsRun: report.inputsRun,
  agreed: report.agreed,
  groups: report.groups.map((g) => ({ id: g.id, kind: g.kind, path: g.path, count: g.count, holds: g.holds, minimal: { args: g.minimal.args, old: g.minimal.old, new: g.minimal.new } })),
});

const cases: [string, Hero, GeneratorSpec[]][] = [
  ['H1 csv', HEROES.csv, []],
  ['H2 brightness', HEROES.brightness, []],
  ['H3 currency', HEROES.currency, []],
  ['H4 group', HEROES.group, []],
  ['H5 date', HEROES.date, [DAY]],
];

for (const [name, hero, specs] of cases) {
  test(`${name}: the sandbox finds what the engine finds in process @hero`, async ({ page }) => {
    test.setTimeout(120_000);
    const [pair] = await discover(snapshotOf([hero.path]), hero.read);
    if (!pair?.old || !pair.new) throw new Error('no pair');
    const proposed = specs.map((spec, i) => ({ param: pair.params[0]?.name ?? '', specs: [{ id: `m${i}`, source: 'model' as const, spec }] }));
    const plan = planInputs(pair, proposed);
    const expected = summary(await run(pair, plan, localExecutor(hero.old, hero.new), { now: () => 0 }));

    await openEngine(page);
    const sides = { old: { [hero.path]: (await hero.read('old', hero.path)) ?? '' }, new: { [hero.path]: (await hero.read('new', hero.path)) ?? '' } };
    const t0 = Date.now();
    expect(await start(page, sides, hero.path, [pair.new.exportName])).toBeNull();
    const buildMs = Date.now() - t0;
    const input: { pair: unknown; plan: unknown } = { pair, plan };
    const report = (await page.evaluate(
      (a) => window.engine.core.run(a.pair as typeof pair, a.plan as typeof plan, window.exec!, { now: () => performance.now() }) as Promise<unknown>,
      input,
    )) as FunctionReport;
    const ms = Date.now() - t0;

    const minimal = report.groups.map((g) => `${g.kind} ${g.path} ${JSON.stringify(g.minimal.args)} → ${JSON.stringify(g.minimal.old)} | ${JSON.stringify(g.minimal.new)}`);
    test.info().annotations.push({ type: 'result', description: `${report.inputsRun} inputs, ${report.groups.length} groups, build ${buildMs} ms, total ${ms} ms; ${minimal.join('; ')}` });
    expect(summary(report)).toStrictEqual(expected);
    expect(report.groups.length).toBeGreaterThan(0);
  });
}
