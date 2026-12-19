// The screen code writes when the model is off, fails or writes a program that fails lint twice. Deterministic:
// the same function and groups always give the same text, and the text always passes lint.
import type { ChangeKind, FunctionBrief, GroupBrief, Outcome, ParamBrief } from '../../api/src/index.ts';
import type { controls, groupViews } from './views.ts';
import { ROOT } from './views.ts';

const TITLES: Record<ChangeKind, string> = {
  'now-throws': 'Now throws where main returned a value',
  'no-longer-throws': 'Now returns a value where main threw',
  'error-changed': 'Throws a different error',
  'type-changed': 'Returns a different type of value',
  'length-changed': 'Returns a different number of items',
  'order-changed': 'Returns the same items in a different order',
  'number-changed': 'Returns a different number',
  'text-changed': 'Returns different text',
  'value-changed': 'Returns a different value',
  'timeout-changed': 'Runs out of time on one side only',
};

type Returned = Extract<Outcome, { kind: 'return' }>['value'];

const isDate = (value: Returned): boolean => typeof value === 'object' && value !== null && '$' in value && value.$ === 'date';
const isPlainObject = (value: Returned): boolean => typeof value === 'object' && value !== null && !Array.isArray(value) && !('$' in value);

/** The view for a group, from its kind and the values its minimal example returned. */
function viewFor(group: GroupBrief): keyof typeof groupViews {
  const values = [group.minimal.old, group.minimal.new].flatMap((o) => (o.kind === 'return' ? [o.value] : []));
  if (values.some(isDate)) return 'Calendar';
  if (group.kind === 'order-changed') return 'TwoLists';
  if (group.kind === 'number-changed') return 'BeforeAfterTable';
  if (values.some((v) => Array.isArray(v) && v.every((item) => typeof item === 'string'))) return 'CellGrid';
  if (values.some((v) => typeof v === 'string')) return 'StringDiff';
  if (values.some(isPlainObject)) return 'Tree';
  if (values.length && values.every((v) => typeof v === 'number' || typeof v === 'boolean')) return 'BeforeAfterTable';
  return 'ValueDiff';
}

const CONTROL_BY_KIND: Partial<Record<ParamBrief['kind'], keyof typeof controls>> = {
  string: 'TextInput',
  number: 'NumberInput',
  boolean: 'Toggle',
  date: 'DateInput',
  enum: 'Select',
  literal: 'Select',
  array: 'ListInput',
  tuple: 'ListInput',
};

/** A deterministic screen for one function: one card per group with a view picked by rule, then the console. */
export function defaultScreen(fn: FunctionBrief, groups: GroupBrief[]): string {
  const q = JSON.stringify;
  const lines: string[] = [];
  const cards = groups.map((group, i) => {
    lines.push(
      `g${i} = Query("group", {id: ${q(group.id)}}, {})`,
      `i${i} = Mutation("mark_intended", {group: ${q(group.id)}})`,
      `f${i} = Mutation("flag", {group: ${q(group.id)}})`,
      `card${i} = GroupCard(g${i}, ${q(TITLES[group.kind])}, ${viewFor(group)}(g${i}), Action([@Run(i${i}), @Run(g${i})]), @Run(f${i}))`,
    );
    return `card${i}`;
  });
  const vars = fn.params.map((_, i) => `$p${i}`);
  lines.push(
    ...vars.map((v) => `${v} = null`),
    `probe = Query("probe", {fn: ${q(fn.id)}, args: [${vars.join(', ')}]}, {})`,
    `console = Console(${q(fn.id)}, [${fn.params
      .map((p, i) => `${CONTROL_BY_KIND[p.kind] ?? 'JsonInput'}(${q(p.name)}, ${vars[i]})`)
      .join(', ')}], probe)`,
  );
  return [`root = ${ROOT}(${q(fn.id)}, [${[...cards, 'console'].join(', ')}])`, ...lines].join('\n');
}
