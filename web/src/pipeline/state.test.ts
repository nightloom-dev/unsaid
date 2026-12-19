import { describe, expect, it } from 'vitest';
import type { FunctionPair, FunctionReport, Group } from '@unsaid/core';
import { initialState, reduce, verdictOf } from './state.ts';
import type { Action, AnalysisState } from './state.ts';

const pair = (id: string): FunctionPair => ({
  id,
  name: id,
  old: { path: 'a.ts', exportName: id },
  new: { path: 'a.ts', exportName: id },
  tier: 1,
  async: false,
  params: [],
  oldText: '',
  newText: '',
  literals: { numbers: [], strings: [] },
});

const group = (id: string, functionId: string): Group => {
  const minimal = { args: [], old: { kind: 'return' as const, value: 1 }, new: { kind: 'return' as const, value: 2 }, specIds: [] };
  return { id, functionId, kind: 'number-changed', path: '$', count: 3, minimal, examples: [], holds: [] };
};

const report = (functionId: string, status: FunctionReport['status'], groups: Group[] = []): FunctionReport => ({
  functionId,
  status,
  ...(status === 'ran' ? {} : { cannotRun: { code: status === 'cannot-run' ? 'dom' : 'limit', detail: '' } }),
  inputsRun: status === 'ran' ? 100 : 0,
  agreed: status === 'ran' ? 100 - groups.length * 3 : 0,
  groups,
  env: null,
  seed: 1,
  ms: 0,
});

const run = (...actions: Action[]): AnalysisState => actions.reduce(reduce, initialState);

describe('pipeline state', () => {
  const pairs = ['f1', 'f2', 'f3', 'f4'].map(pair);
  const ran = run(
    { type: 'functions', pairs },
    { type: 'report', report: report('f1', 'ran', [group('g1', 'f1'), group('g2', 'f1'), group('g3', 'f1')]) },
    { type: 'report', report: report('f2', 'cannot-run') },
    { type: 'report', report: report('f3', 'not-analysed') },
    { type: 'labels', labels: [{ groupId: 'g1', label: 'described', stance: 'mentions', quote: 'q', source: 'title' }] },
    { type: 'labels', labels: [{ groupId: 'g2', label: 'unsaid', stance: 'none', quote: null, source: null }, { groupId: 'zz', label: 'unsaid', stance: 'none', quote: null, source: null }] },
    { type: 'stage', stage: 'done' },
  );

  it('INV-10: every function found is ran, cannot run or not analysed, a function without a report counting as not analysed', () => {
    const v = ran.verdict;
    expect(v).toMatchObject({ found: 4, ran: 1, cannotRun: 1, notAnalysed: 2, inputs: 100 });
    expect(v && v.ran + v.cannotRun + v.notAnalysed).toBe(v?.found);
  });

  it('counts groups as described, unsaid, intended or not checked, and keeps only labels of known groups', () => {
    expect(ran.verdict).toMatchObject({ changes: 3, described: 1, unsaid: 1, notChecked: 1, intended: 0 });
    expect(ran.functions[0]?.labels.map((l) => l.groupId)).toEqual(['g1', 'g2']);
  });

  it('moves a group to intended and back, and the verdict follows', () => {
    const marked = reduce(ran, { type: 'intended', groupId: 'g2' });
    expect(marked.verdict).toMatchObject({ unsaid: 0, intended: 1 });
    expect(reduce(marked, { type: 'intended', groupId: 'g2' }).verdict).toEqual(ran.verdict);
    expect(reduce(ran, { type: 'intended', groupId: 'nope' })).toEqual(ran);
  });

  it('has no verdict before the end, and fails with a message', () => {
    expect(run({ type: 'functions', pairs }).verdict).toBeUndefined();
    expect(run({ type: 'failed', message: 'not found' })).toMatchObject({ stage: 'failed', error: { message: 'not found' } });
  });

  it('agrees with verdictOf on the same functions', () => {
    expect(verdictOf(ran.functions)).toEqual(ran.verdict);
  });
});
