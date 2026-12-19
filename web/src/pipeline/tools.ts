// The tools a screen program calls through the Renderer's toolProvider. Every number they return comes from a run.
import { groupArgsSchema, groupMutationArgsSchema, probeArgsSchema } from '@unsaid/screen';
import type { GroupToolResult } from '@unsaid/screen';
import { probe } from '@unsaid/core';
import type { Executor } from '@unsaid/core';
import type { Action, AnalysisState } from './state.ts';

export type Tools = Record<string, (args: Record<string, unknown>) => Promise<unknown>>;

/**
 * `group` and `probe` read; `mark_intended` and `flag` act. Arguments come from a model's program, so each is checked.
 * An unknown id answers `{}`, the same as a query still loading: the view shows nothing.
 */
export function toolsFor(get: () => AnalysisState, dispatch: (action: Action) => void, executors: Map<string, Executor>): Tools {
  const find = (groupId: string) => {
    for (const f of get().functions) {
      const group = f.report?.groups.find((g) => g.id === groupId);
      if (group) return { f, group };
    }
    return null;
  };
  return {
    group: async (args) => {
      const found = find(groupArgsSchema.parse(args).id);
      if (!found) return {};
      const { f, group } = found;
      const result: GroupToolResult = { ...group, intended: f.intended.includes(group.id) };
      const label = f.labels.find((l) => l.groupId === group.id);
      return label ? { ...result, label } : result;
    },
    probe: async (args) => {
      const { fn, args: values } = probeArgsSchema.parse(args);
      const pair = get().functions.find((f) => f.pair.id === fn)?.pair;
      const exec = executors.get(fn);
      // Nothing to run before the first control is set, or for a function without a sandbox.
      if (!pair || !exec || values.length !== pair.params.length || values.every((v) => v === null)) return {};
      return probe(pair, values, exec);
    },
    mark_intended: async (args) => {
      dispatch({ type: 'intended', groupId: groupMutationArgsSchema.parse(args).group });
      return {};
    },
    flag: async (args) => {
      dispatch({ type: 'flag', groupId: groupMutationArgsSchema.parse(args).group });
      return {};
    },
  };
}
