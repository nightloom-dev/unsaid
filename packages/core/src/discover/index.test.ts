import { describe, expect, it } from 'vitest';
import type { FunctionPair } from '../functions.ts';
import { snapshotOf as snapshot } from '../fixtures/index.ts';
import type { FileReader } from '../pr.ts';
import { SIDES } from './fixtures/sources.ts';
import { discover } from './index.ts';

const read: FileReader = (side, path) => Promise.resolve((SIDES[side] as Record<string, string>)[path] ?? null);

const byName = (pairs: FunctionPair[]): Record<string, FunctionPair> => Object.fromEntries(pairs.map((pair) => [pair.name, pair]));

describe('discover', () => {
  it('finds the changed functions of every export form and skips the ones that did not change', async () => {
    const pairs = await discover(snapshot(['src/forms.ts'], ['src/helper.ts'], ['README.md']), read);
    expect(pairs.map((pair) => [pair.id, pair.name, pair.tier])).toStrictEqual([
      ['src/forms.ts#arrow', 'arrow', 1],
      ['src/forms.ts#declared', 'declared', 2],
      ['src/forms.ts#default', 'main', 1],
      ['src/forms.ts#renamed', 'renamed', 2],
      ['src/helper.ts#helper', 'helper', 1],
    ]);
    const arrow = byName(pairs)['arrow'];
    expect(arrow?.params).toStrictEqual([
      { name: 'text', shape: { kind: 'string' }, optional: false, typeText: 'string' },
      { name: 'times', shape: { kind: 'number' }, optional: true, typeText: '' },
    ]);
    expect(arrow?.literals).toStrictEqual({ numbers: [1, 2], strings: ['-', 'x+'] });
    expect([arrow?.old, arrow?.new, arrow?.async, arrow?.cannotRun]).toStrictEqual([
      { path: 'src/forms.ts', exportName: 'arrow' },
      { path: 'src/forms.ts', exportName: 'arrow' },
      false,
      undefined,
    ]);
    expect(arrow?.oldText).toBe('export const arrow = (text: string, times = 2): string => text.repeat(times);');
    expect(byName(pairs)['declared']?.literals.numbers).toStrictEqual([2, 3]);
  });

  it('is the same on every run', async () => {
    const files: [string][] = [['src/forms.ts'], ['src/helper.ts'], ['src/cannot.ts']];
    expect(await discover(snapshot(...files), read)).toStrictEqual(await discover(snapshot(...files), read));
  });

  it('follows a re-export through a tsconfig path to the body, and keeps the old signature', async () => {
    const pairs = await discover(snapshot(['lib/plan.ts'], ['lib/format.ts', 'added']), read);
    expect(pairs.map((pair) => [pair.id, pair.cannotRun?.code])).toStrictEqual([
      ['lib/format.ts#formatMoney', 'added'],
      ['lib/plan.ts#formatMoney', undefined],
    ]);
    const moved = pairs[1];
    expect([moved?.old, moved?.new]).toStrictEqual([
      { path: 'lib/plan.ts', exportName: 'formatMoney' },
      { path: 'lib/plan.ts', exportName: 'formatMoney' },
    ]);
    expect(moved?.params.map((param) => param.name)).toStrictEqual(['amount']);
    expect(moved?.newText).toContain('digits = 0');
    expect(moved?.literals.numbers).toStrictEqual([0, 2]);
  });

  it('pairs a function that moved to another file and reports added and removed ones', async () => {
    const pairs = await discover(snapshot(['src/moved-from.ts'], ['src/moved-to.ts', 'added'], ['src/extra.ts', 'added'], ['src/gone.ts', 'removed']), read);
    expect(pairs.map((pair) => [pair.id, pair.old?.path ?? null, pair.new?.path ?? null, pair.cannotRun?.code])).toStrictEqual([
      ['src/extra.ts#fresh', null, 'src/extra.ts', 'added'],
      ['src/gone.ts#dropped', 'src/gone.ts', null, 'removed'],
      ['src/moved-to.ts#get', 'src/moved-from.ts', 'src/moved-to.ts', undefined],
    ]);
  });

  it('reads parameter types into shapes', async () => {
    const [pair] = await discover(snapshot(['src/shapes.ts']), read);
    const shapes = Object.fromEntries((pair?.params ?? []).map((param) => [param.name, param.shape]));
    expect(shapes).toStrictEqual({
      person: {
        kind: 'object',
        fields: [
          { name: 'name', shape: { kind: 'string' }, optional: false },
          { name: 'age', shape: { kind: 'number' }, optional: true },
          { name: 'tags', shape: { kind: 'array', element: { kind: 'string' } }, optional: false },
        ],
      },
      modes: {
        kind: 'array',
        element: { kind: 'union', options: [{ kind: 'literal', value: 'fast' }, { kind: 'literal', value: 'slow' }, { kind: 'literal', value: 3 }] },
      },
      pair: { kind: 'tuple', elements: [{ kind: 'number' }, { kind: 'union', options: [{ kind: 'string' }, { kind: 'undefined' }] }] },
      scores: { kind: 'object', fields: [], index: { kind: 'number' } },
      when: { kind: 'map', key: { kind: 'string' }, value: { kind: 'date' } },
      bytes: { kind: 'union', options: [{ kind: 'bytes', type: 'Uint8Array' }, { kind: 'null' }] },
      level: { kind: 'enum', name: 'Level', values: [0, 5, 'text'] },
      generic: { kind: 'unknown' },
      imported: { kind: 'object', fields: [{ name: 'id', shape: { kind: 'number' }, optional: false }] },
      arg9: { kind: 'object', fields: [{ name: 'deep', shape: { kind: 'set', element: { kind: 'bigint' } }, optional: false }] },
      flag: { kind: 'boolean' },
    });
    expect(pair?.params.at(-1)).toMatchObject({ optional: true, typeText: '' });
  });

  it('gives each function that cannot run its own reason', async () => {
    const pairs = byName(await discover(snapshot(['src/cannot.ts']), read));
    const reasons = Object.fromEntries(Object.values(pairs).map((pair) => [pair.name, pair.cannotRun ?? null]));
    expect(reasons).toStrictEqual({
      readsFile: { code: 'file-system', detail: 'node:fs' },
      touchesDom: { code: 'dom', detail: 'document' },
      takesCallback: { code: 'unsupported-param', detail: 'each: function' },
      counts: { code: 'hidden-state', detail: 'module state: counter' },
      countsThroughHelper: { code: 'hidden-state', detail: 'module state: counter' },
      callsNetwork: { code: 'network', detail: 'fetch' },
      usesThis: { code: 'hidden-state', detail: 'uses this' },
      yields: { code: 'hidden-state', detail: 'generator function: the result is an iterator' },
      evaluates: { code: 'eval', detail: 'eval' },
      takesInstance: { code: 'unsupported-param', detail: 'shape: class instance' },
      takesRest: { code: 'unsupported-param', detail: 'parts: rest parameter' },
      queries: { code: 'database', detail: 'pg' },
      readsEnv: { code: 'node-builtin', detail: 'process' },
      optionalCallback: null,
      shadows: null,
    });
    expect(pairs['callsNetwork']?.async).toBe(true);
    expect(pairs['usesThis']?.params.map((param) => param.name)).toStrictEqual(['n']);
    expect(pairs['optionalCallback']?.params[1]).toMatchObject({ shape: { kind: 'undefined' }, optional: true });
  });
});

describe('discover over the network', () => {
  // Each read is a request in the browser: a made-up repo where every read waits a tick and is counted.
  const REPO: Record<string, string> = {
    'src/types.d.ts': 'export interface Money { cents: number; currency: string }',
    'src/price.ts': "import data from './rates.json';\nimport './price.css';\nimport type { Money } from './types';\nexport const show = (m: Money): string => `${m.cents}`;",
    'src/other.ts': 'export const twice = (n: number): number => n * 2;',
  };
  const NEW: Record<string, string> = { ...REPO, 'src/price.ts': REPO['src/price.ts']?.replace('`${m.cents}`', '`${m.cents} ${m.currency}`') ?? '', 'src/other.ts': 'export const twice = (n: number): number => n + n;' };
  const network = () => {
    const asked: string[] = [];
    let open = 0;
    let most = 0;
    const read: FileReader = async (side, path) => {
      asked.push(`${side} ${path}`);
      most = Math.max(most, (open += 1));
      await new Promise((resolve) => setTimeout(resolve, 1));
      open -= 1;
      return (side === 'old' ? REPO : NEW)[path] ?? null;
    };
    return { asked, read, most: () => most };
  };

  it('asks for no file behind a data or style import, reads types from a .d.ts, and reads files at the same time', async () => {
    const net = network();
    const progress: [number, number][] = [];
    const pairs = await discover(snapshot(['src/price.ts'], ['src/other.ts']), net.read, (done, total) => progress.push([done, total]));
    expect(pairs.map((pair) => pair.id)).toStrictEqual(['src/other.ts#twice', 'src/price.ts#show']);
    expect(byName(pairs)['show']?.params[0]?.shape).toStrictEqual({
      kind: 'object',
      fields: [
        { name: 'cents', shape: { kind: 'number' }, optional: false },
        { name: 'currency', shape: { kind: 'string' }, optional: false },
      ],
    });
    expect(net.asked.filter((ask) => /rates|price\.css/.test(ask))).toStrictEqual([]);
    expect(net.asked.filter((ask) => ask.startsWith('new src/types'))).toStrictEqual(['new src/types.ts', 'new src/types.tsx', 'new src/types.d.ts']);
    expect(net.most()).toBeGreaterThan(1);
    expect(progress.map(([, total]) => total)).toStrictEqual([2, 2]);
    expect(progress.map(([done]) => done)).toStrictEqual([1, 2]);
  });
});
