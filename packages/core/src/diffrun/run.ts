import { generate } from '../domains/index.ts';
import type { Draw } from '../domains/index.ts';
import { group, signature } from '../group/index.ts';
import { DEFAULT_BUDGET } from '../run.ts';
import type { Example, FunctionReport, Group, Run } from '../run.ts';
import { shrink } from '../shrink/index.ts';
import { callBoth, diffRun } from './diffrun.ts';
import type { Answer } from './diffrun.ts';

/** Groups beyond this many keep their first example as the minimal one. */
const MAX_SHRUNK_GROUPS = 12;

/** True when an answer shows the same change as the group: same kind at the same place, and nothing was cut off. */
function keeps(answer: Answer, found: Group): boolean {
  if (answer.old.kind === 'blocked' || answer.new.kind === 'blocked') return false;
  const other = signature(answer.old, answer.new);
  return other !== null && other.kind === found.kind && other.path === found.path;
}

export const run: Run = async (pair, plan, exec, options) => {
  const start = options.now();
  const report: FunctionReport = { functionId: pair.id, status: 'ran', inputsRun: 0, agreed: 0, groups: [], env: null, seed: plan.seed, ms: 0 };
  if (pair.cannotRun) return { ...report, status: 'cannot-run', cannotRun: pair.cannotRun };

  const budget = { ...DEFAULT_BUDGET, ...options.budget };
  const draws = generate(plan);
  const signatures = new Set<string>();
  let counted = 0;
  const result = await diffRun(
    pair.id,
    draws.map((draw) => draw.args),
    exec,
    {
      now: options.now,
      budget,
      onBatch: (inputsRun, divergences) => {
        for (const divergence of divergences.slice(counted)) {
          const found = signature(divergence.old, divergence.new);
          if (found) signatures.add(`${found.kind}|${found.path}`);
        }
        counted = divergences.length;
        const inputsPlanned = Math.min(draws.length, budget.maxInputs);
        options.onProgress?.({ functionId: pair.id, inputsRun, inputsPlanned, diverged: counted, groups: signatures.size });
      },
    },
  );
  Object.assign(report, { inputsRun: result.inputsRun, agreed: result.agreed, env: result.env });
  if (result.cannotRun) return { ...report, status: 'cannot-run', cannotRun: result.cannotRun, ms: options.now() - start };

  const origin = new Map<Example, Draw>();
  for (const divergence of result.divergences) {
    const draw = draws[divergence.index];
    if (draw) origin.set({ args: divergence.args, old: divergence.old, new: divergence.new, specIds: draw.specIds }, draw);
  }
  report.groups = group(pair.id, [...origin.keys()], pair.params.map((param) => param.name));

  // Shrinking sends extra batches, so it gets as much time again as the run itself and no more.
  const deadline = start + 2 * budget.maxMs;
  const step = Math.max(1, budget.batchSize);
  for (const found of report.groups.slice(0, MAX_SHRUNK_GROUPS)) {
    const first = origin.get(found.minimal);
    if (first === undefined) continue;
    await shrink(first, async (candidates) => {
      for (let at = 0; at < candidates.length && options.now() < deadline; at += step) {
        const batch = candidates.slice(at, at + step);
        const answers = await callBoth(pair.id, batch.map((candidate) => candidate.args), exec);
        const kept = answers.findIndex((answer) => keeps(answer, found));
        const [answer, candidate] = [answers[kept], batch[kept]];
        if (answer && candidate) {
          found.minimal = { ...answer, specIds: candidate.specIds };
          return at + kept;
        }
      }
      return -1;
    });
  }
  return { ...report, ms: options.now() - start };
};
