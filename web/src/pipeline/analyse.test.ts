import { describe, expect, it, vi } from 'vitest';
import { labelsRequestSchema, planRequestSchema, screenRequestSchema } from '@unsaid/api';
import type { GalleryFile, ScreenEvent } from '@unsaid/api';
import type { FileReader } from '@unsaid/core';
import { defaultScreen } from '@unsaid/screen';
import { HEROES, localExecutor, snapshotOf } from '../../../packages/core/src/fixtures/index.ts';
import type { Hero } from '../../../packages/core/src/fixtures/index.ts';
import { createPipeline, PR_LIMITS } from './analyse.ts';
import type { Adapters, Analysis, Built, Mode } from './analyse.ts';
import type { AnalysisState } from './state.ts';

type Server = (path: string, body: unknown) => Response;

const sse = (events: ScreenEvent[]) =>
  new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  });

/** A stand-in for our server: no proposals, the first group described with a quote of the title, screens as the default program in two pieces. */
const server: Server = (path, body) => {
  if (path === '/api/analysis/plan') return Response.json({ plans: planRequestSchema.parse(body).functions.map(() => []), cached: false });
  if (path === '/api/analysis/labels') {
    const [first, ...rest] = labelsRequestSchema.parse(body).groups;
    const labels = [
      ...(first ? [{ groupId: first.id, label: 'described', stance: 'mentions', quote: 'Faster CSV', source: 'title' }] : []),
      ...rest.map((g) => ({ groupId: g.id, label: 'unsaid', stance: 'none', quote: null, source: null })),
    ];
    return Response.json({ labels, cached: false });
  }
  const { fn, groups } = screenRequestSchema.parse(body);
  const text = defaultScreen(fn, groups);
  const half = text.indexOf('\n', text.length / 2) + 1;
  return sse([{ type: 'delta', text: text.slice(0, half) }, { type: 'delta', text: text.slice(half) }, { type: 'done', cached: false, source: 'model' }]);
};

function adapters(heroes: Hero[], answer: Server, calls: string[] = []): Adapters<Built> {
  const byPath = new Map(heroes.map((h) => [h.path, h]));
  const read: FileReader = (side, path) => byPath.get(path)?.read(side, path) ?? Promise.resolve(null);
  return {
    loadSnapshot: async () => ({ ...snapshotOf(...heroes.map((h): [string] => [h.path])), title: 'Faster CSV parsing' }),
    reader: () => read,
    build: async (side, _, path) => ({ resolved: [{ pkg: `${side}-${path}`, version: '1.0.0' }] }),
    createExecutor: async (_old, _new, pairs) => {
      const hero = heroes.find((h) => pairs[0]?.id.startsWith(`${h.path}#`));
      if (!hero) throw new Error('no hero');
      return localExecutor(hero.old, hero.new);
    },
    fetch: async (input, init) => {
      const path = String(input);
      calls.push(path);
      return answer(path, JSON.parse(String(init?.body)));
    },
    now: () => 0,
  };
}

/** Runs to `done` or `failed` and gives the last state. */
function finish(analysis: Analysis): Promise<AnalysisState> {
  return new Promise((resolve) => {
    analysis.subscribe((state) => {
      if (state.stage === 'done' || state.stage === 'failed') resolve(state);
    });
  });
}

const REF = { owner: 'o', repo: 'r', number: 1 };

async function analyse(heroes: Hero[], answer: Server = server, mode: Mode = 'live') {
  const calls: string[] = [];
  const analysis = createPipeline(adapters(heroes, answer, calls))(REF, mode);
  const state = await finish(analysis);
  return { analysis, state, calls };
}

describe('pipeline, live', () => {
  it('takes two heroes from the link to the verdict, with labels, model screens and the bundle packages', async () => {
    const { state, calls } = await analyse([HEROES.csv, HEROES.currency]);
    expect(state.stage).toBe('done');
    expect(state.verdict).toMatchObject({ found: 2, ran: 2, cannotRun: 0, notAnalysed: 0, described: 1, intended: 0, notChecked: 0 });
    expect(state.verdict?.changes).toBe(state.verdict && state.verdict.described + state.verdict.unsaid);
    for (const f of state.functions) {
      expect(f.report?.status).toBe('ran');
      expect(f.screen).toMatchObject({ streaming: false, source: 'model' });
      expect(f.resolved.map((r) => r.pkg)).toEqual([`old-${f.pair.old?.path}`, `new-${f.pair.new?.path}`]);
    }
    expect(calls).toEqual(['/api/analysis/plan', '/api/analysis/labels', '/api/analysis/screen', '/api/analysis/screen']);
  });

  it('goes on without the model when the allowance is spent: no labels, default screens, a notice', async () => {
    const spent: Server = () => Response.json({ error: { code: 'allowance-spent', message: 'spent' } }, { status: 429 });
    const { state } = await analyse([HEROES.csv], spent);
    expect(state).toMatchObject({ stage: 'done', notice: { code: 'allowance-spent' } });
    expect(state.verdict?.notChecked).toBe(state.verdict?.changes);
    expect(state.functions[0]?.screen).toMatchObject({ source: 'default', streaming: false });
  });

  it('checks the stream again: a reset clears the text, a line that fails lint gives the default screen', async () => {
    const shady: Server = (path, body) =>
      path === '/api/analysis/screen'
        ? sse([
            { type: 'delta', text: 'root = Gone("x")\n' },
            { type: 'reset' },
            { type: 'delta', text: 'n = Note("Seen 12 times")\n' },
            { type: 'done', cached: false, source: 'model' },
          ])
        : server(path, body);
    const { state, analysis } = await analyse([HEROES.csv], shady);
    expect(state.functions[0]?.screen?.source).toBe('default');
    expect(JSON.stringify(state.functions[0]?.screen)).not.toContain('12');
    expect(Object.keys(analysis.recording())).toHaveLength(2); // plan and labels; the default screen is not an answer
  });

  it('gives each function a report even when its build fails', async () => {
    const failing = adapters([HEROES.csv], server);
    failing.build = async () => ({ cannotRun: { code: 'import-unresolved', detail: 'left-pad' } });
    const state = await finish(createPipeline(failing)(REF, 'live'));
    expect(state.functions[0]?.report).toMatchObject({ status: 'cannot-run', cannotRun: { code: 'import-unresolved', detail: 'left-pad' } });
    expect(state.verdict).toMatchObject({ found: 1, cannotRun: 1 });
  });

  it('counts the 60 s of a pull request from the run stage: a slow plan step does not leave every function not analysed', async () => {
    let clock = 0;
    const slow = adapters([HEROES.csv, HEROES.currency], (path, body) => {
      if (path === '/api/analysis/plan') clock += 61_000;
      return server(path, body);
    });
    slow.now = () => clock;
    const state = await finish(createPipeline(slow)(REF, 'live'));
    expect(state.verdict).toMatchObject({ found: 2, ran: 2, notAnalysed: 0 });
  });

  it('reads no test file and lists it, and counts the changed files read while discovery runs', async () => {
    const withTest = adapters([HEROES.csv], server);
    const real = withTest.loadSnapshot;
    withTest.loadSnapshot = async (ref) => {
      const snapshot = await real(ref);
      return { ...snapshot, files: [...snapshot.files, { path: 'src/__tests__/csv.test.ts', status: 'modified' }] };
    };
    const asked: string[] = [];
    const read = withTest.reader(snapshotOf());
    withTest.reader = () => (side, path) => (asked.push(path), read(side, path));
    const seen: AnalysisState['files'][] = [];
    const analysis = createPipeline(withTest)(REF, 'live');
    analysis.subscribe((s) => s.stage === 'discover' && seen.push(s.files));
    const state = await finish(analysis);
    expect(state.skipped).toStrictEqual([{ path: 'src/__tests__/csv.test.ts', reason: 'test file' }]);
    expect(asked.filter((path) => path.includes('__tests__'))).toStrictEqual([]);
    expect(seen.at(-1)).toStrictEqual({ done: 1, total: 1 });
    expect(state.verdict).toMatchObject({ found: 1, ran: 1 });
  });

  it('stops with a reason when discovery does not finish in time, instead of waiting for good', async () => {
    vi.useFakeTimers();
    try {
      const stuck = adapters([HEROES.csv], server);
      stuck.reader = () => () => new Promise(() => {});
      const ended = finish(createPipeline(stuck)(REF, 'live'));
      await vi.advanceTimersByTimeAsync(PR_LIMITS.discoverMs);
      expect(await ended).toMatchObject({ stage: 'failed', error: { message: expect.stringMatching(/took longer than 15 seconds/) } });
    } finally {
      vi.useRealTimers();
    }
  });

  it('fails with the message when the pull request cannot be read', async () => {
    const unreadable = adapters([HEROES.csv], server);
    unreadable.loadSnapshot = () => Promise.reject(new Error('Not Found'));
    expect(await finish(createPipeline(unreadable)(REF, 'live'))).toMatchObject({ stage: 'failed', error: { message: 'Not Found' } });
  });
});

describe('pipeline, gallery', () => {
  it('replays a recorded analysis with no /api call at all (INV-8)', async () => {
    const live = await analyse([HEROES.csv, HEROES.brightness]);
    const file: GalleryFile = {
      slug: 'csv',
      snapshot: live.state.snapshot ?? snapshotOf(),
      recordedAt: '2026-12-19T12:00:00.000Z',
      model: 'claude-sonnet-5-5',
      engine: 'test',
      steps: live.analysis.recording() as GalleryFile['steps'],
    };
    expect(Object.keys(file.steps)).toHaveLength(4);
    const offline: Server = (path) => {
      throw new Error(`no network in the gallery: ${path}`);
    };
    const { state, calls } = await analyse([HEROES.csv, HEROES.brightness], offline, { gallery: file });
    expect(calls).toEqual([]);
    expect(state.verdict).toEqual(live.state.verdict);
    expect(state.functions.map((f) => [f.labels, f.screen])).toEqual(live.state.functions.map((f) => [f.labels, f.screen]));
  });
});

describe('tools', () => {
  it('serve groups with label and intended state, run the console on the same sandbox, and flag', async () => {
    const { state, analysis } = await analyse([HEROES.currency]);
    const group = state.functions[0]?.report?.groups[0];
    if (!group) throw new Error('no group');
    expect(await analysis.tools.group?.({ id: group.id })).toMatchObject({ id: group.id, intended: false, label: { label: 'described' } });
    expect(await analysis.tools.group?.({ id: 'ffffffff' })).toEqual({});
    await expect(analysis.tools.group?.({ id: 7 })).rejects.toThrow();

    let latest = state;
    analysis.subscribe((s) => (latest = s));
    await analysis.tools.mark_intended?.({ group: group.id });
    expect(latest.verdict).toMatchObject({ intended: 1, described: 0 });
    expect(await analysis.tools.group?.({ id: group.id })).toMatchObject({ intended: true });
    await analysis.tools.flag?.({ group: group.id });
    expect(latest.flagged).toBe(group.id);
    analysis.dismissFlag();
    expect(latest.flagged).toBeNull();

    const fn = group.functionId;
    expect(await analysis.tools.probe?.({ fn, args: [null] })).toEqual({});
    expect(await analysis.tools.probe?.({ fn, args: [416.67] })).toEqual({
      old: { kind: 'return', value: '$416.67' },
      new: { kind: 'return', value: '$417' },
      same: false,
    });
    analysis.cancel();
    expect(await analysis.tools.probe?.({ fn, args: [1] })).toEqual({});
  });
});
