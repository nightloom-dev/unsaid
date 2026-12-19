import * as fc from 'fast-check';
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';
import { canonical, encode } from '../../../codec/src/index.ts';
import type { Encoded } from '../../../codec/src/index.ts';
import type { InputPlan } from '../inputs.ts';
import { arbitraryOf } from './arbitrary.ts';

export { planInputs } from './plan.ts';

/** Most smaller candidates offered for one argument in one step of shrinking. */
const MAX_SMALLER = 24;

/** One generated input that still knows how to become smaller. */
export interface Draw {
  /** The arguments, one per parameter. */
  args: Encoded[];
  /** `specIds[i]` is the spec that made `args[i]`. */
  specIds: string[];
  /** Inputs one step smaller: one argument shrunk by its generator, the others kept. Most promising first; the same list every time. */
  smaller(): Draw[];
}

interface Pick {
  id: string;
  arbitrary: fc.Arbitrary<unknown>;
  value: fc.Value<unknown>;
}

function drawOf(picks: Pick[]): Draw {
  return {
    args: picks.map((pick) => encode(pick.value.value)),
    specIds: picks.map((pick) => pick.id),
    smaller: () =>
      picks.flatMap((pick, at) => {
        const out: Draw[] = [];
        const shrunk: Iterable<fc.Value<unknown>> = pick.arbitrary.shrink(pick.value.value, pick.value.context);
        for (const value of shrunk) {
          out.push(drawOf(picks.map((other, i) => (i === at ? { ...pick, value } : other))));
          if (out.length >= MAX_SMALLER) break;
        }
        return out;
      }),
  };
}

/** The inputs of a plan: `plan.runs` draws from the seeded generator, without repeats. The same plan always gives the same list. */
export function generate(plan: InputPlan): Draw[] {
  const random = new fc.Random(xoroshiro128plus(plan.seed));
  const params = plan.params.map((param) => param.specs.map((planned) => ({ id: planned.id, arbitrary: arbitraryOf(planned.spec) })));
  const seen = new Set<string>();
  const draws: Draw[] = [];
  for (let run = 0; run < plan.runs; run += 1) {
    const picks = params.flatMap((specs): Pick[] => {
      const chosen = specs[random.nextInt(0, specs.length - 1)];
      // Every second draw leans towards small and edge values.
      return chosen ? [{ ...chosen, value: chosen.arbitrary.generate(random, run % 2 === 0 ? 3 : undefined) }] : [];
    });
    const draw = drawOf(picks);
    const key = canonical(draw.args);
    if (picks.length === params.length && !seen.has(key)) {
      seen.add(key);
      draws.push(draw);
    }
  }
  return draws;
}
