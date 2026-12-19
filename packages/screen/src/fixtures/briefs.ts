// A function and three behaviour groups shaped like the heroes. Read by tests only.
import type { FunctionBrief, GroupBrief } from '../../../api/src/index.ts';

export const FN: FunctionBrief = {
  id: 'src/utils/stormReportCsv.ts#splitCsvLine',
  name: 'splitCsvLine',
  path: 'src/utils/stormReportCsv.ts',
  params: [
    { name: 'line', typeText: 'string', optional: false, kind: 'string' },
    { name: 'arg1', typeText: '', optional: true, kind: 'unknown' },
  ],
  oldText: 'export const splitCsvLine = (line: string): string[] => line.split(",");',
  newText: 'export const splitCsvLine = (line: string): string[] => line.split(/,/);',
};

const minimal = (oldValue: GroupBrief['minimal']['args'][number], newValue: GroupBrief['minimal']['args'][number]) => ({
  args: ['a,"b,c', null],
  old: { kind: 'return' as const, value: oldValue },
  new: { kind: 'return' as const, value: newValue },
  specIds: ['line:model:0', 'arg1:type:0'],
});

export const CELLS: GroupBrief = {
  id: '0a1b2c3d',
  functionId: FN.id,
  kind: 'value-changed',
  path: '$[]',
  count: 12,
  minimal: minimal(['a', 'b,c'], ['a,b', 'c']),
  holds: ['odd count of "'],
};

export const DATE: GroupBrief = {
  ...CELLS,
  id: '9f8e7d6c',
  kind: 'value-changed',
  path: '$',
  minimal: minimal({ $: 'date', iso: null }, { $: 'date', iso: '2024-03-01T00:00:00.000Z' }),
};

export const THROWS: GroupBrief = {
  ...CELLS,
  id: 'deadbeef',
  kind: 'now-throws',
  minimal: { ...CELLS.minimal, new: { kind: 'throw', name: 'TypeError', message: 'x is undefined' } },
};

export const KNOWN = { functionId: FN.id, groupIds: [CELLS.id, DATE.id, THROWS.id], params: ['line', 'arg1'] };
