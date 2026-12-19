import { canonical, decode } from '../../../codec/src/index.ts';
import { describe, expect, it } from 'vitest';
import type { FunctionPair, Param } from '../functions.ts';
import { generatorSpecSchema } from '../inputs.ts';
import type { GeneratorSpec, ParamPlan } from '../inputs.ts';
import { generate, planInputs } from './index.ts';

const param = (name: string, shape: Param['shape'], optional = false): Param => ({ name, shape, optional, typeText: '' });
const pairOf = (id: string, params: Param[], literals: FunctionPair['literals'] = { numbers: [], strings: [] }): FunctionPair => ({
  id,
  name: id,
  old: { path: 'src/a.ts', exportName: id },
  new: { path: 'src/a.ts', exportName: id },
  tier: 1,
  async: false,
  params,
  oldText: '',
  newText: '',
  literals,
});
const specsOf = (plan: ParamPlan | undefined, source: string): GeneratorSpec[] =>
  (plan?.specs ?? []).filter((planned) => planned.source === source).map((planned) => planned.spec);

const csv = pairOf('split', [param('line', { kind: 'string' })], { numbers: [100], strings: ['"', ',', '^\\d+$'] });

describe('planInputs', () => {
  it('derives specs from the type and from the literals of both versions', () => {
    const plan = planInputs(csv);
    expect([plan.functionId, plan.runs, plan.params.map((p) => p.param)]).toStrictEqual(['split', 2000, ['line']]);
    expect(specsOf(plan.params[0], 'type')).toStrictEqual([{ kind: 'string', minLength: 0, maxLength: 12, alphabet: null }]);
    const [tokens, alphabet, literals] = specsOf(plan.params[0], 'literal');
    expect(tokens).toMatchObject({ kind: 'tokens', tokens: ['"', ',', '^', '\\', 'd', '+', '$', 'a', 'b', '0', '1', ' ', '^\\d+$', '100'] });
    expect(alphabet).toStrictEqual({ kind: 'string', minLength: 0, maxLength: 12, alphabet: '",^\\d+$ab01 ' });
    expect(literals).toStrictEqual({ kind: 'oneOf', options: ['"', ',', '^\\d+$'].map((value) => ({ kind: 'constant', value })) });

    const limit = planInputs(pairOf('cap', [param('n', { kind: 'number' })], { numbers: [100], strings: [] }));
    expect(specsOf(limit.params[0], 'literal')).toStrictEqual([{ kind: 'oneOf', options: [99, 100, 101].map((value) => ({ kind: 'constant', value })) }]);
  });

  it('gives a plan whose every spec passes the catalogue limits, with unique ids', () => {
    const shapes: Param['shape'][] = [
      { kind: 'object', fields: [{ name: 'tags', shape: { kind: 'array', element: { kind: 'array', element: { kind: 'array', element: { kind: 'string' } } } }, optional: false }], index: { kind: 'number' } },
      { kind: 'union', options: [{ kind: 'bytes', type: 'Float64Array' }, { kind: 'date' }, { kind: 'null' }, { kind: 'enum', name: 'E', values: [1, 'a'] }] },
      { kind: 'tuple', elements: [{ kind: 'bigint' }, { kind: 'literal', value: true }, { kind: 'map', key: { kind: 'string' }, value: { kind: 'number' } }] },
      { kind: 'unknown' },
    ];
    const plan = planInputs(pairOf('wide', shapes.map((shape, i) => param(`p${i}`, shape, i === 3)), { numbers: [-1, 0.5], strings: ['x'.repeat(300)] }));
    const all = plan.params.flatMap((p) => p.specs);
    expect(all.every((planned) => generatorSpecSchema.safeParse(planned.spec).success)).toBe(true);
    expect(new Set(all.map((planned) => planned.id)).size).toBe(all.length);
    expect(specsOf(plan.params[3], 'type').at(-1)).toStrictEqual({ kind: 'constant', value: { $: 'undefined' } });
  });

  it('keeps valid model proposals for real parameters and drops the rest', () => {
    const date: GeneratorSpec = { kind: 'template', parts: [{ text: '2024-02-' }, { slot: { kind: 'integer', min: 28, max: 31 }, pad: 2 }] };
    const proposed: ParamPlan[] = [
      { param: 'line', specs: [{ id: 'm1', source: 'model', spec: date }, { id: 'm2', source: 'model', spec: { kind: 'string', minLength: 0, maxLength: 10_000, alphabet: null } }] },
      { param: 'nope', specs: [{ id: 'm3', source: 'model', spec: { kind: 'boolean' } }] },
    ];
    const plan = planInputs(csv, proposed);
    expect(plan.params[0]?.specs.filter((planned) => planned.source === 'model')).toStrictEqual([{ id: 'line:model0', source: 'model', spec: date }]);
    expect(specsOf(plan.params[0], 'type')).toStrictEqual(specsOf(planInputs(csv).params[0], 'type'));
  });
});

describe('generate', () => {
  it('gives the same list for the same plan, without repeats, one argument per parameter from a planned spec', () => {
    const pair = pairOf('mix', [param('line', { kind: 'string' }), param('n', { kind: 'number' }, true)], { numbers: [7], strings: [','] });
    const plan = planInputs(pair);
    const [first, second] = [generate(plan), generate(planInputs(pair))];
    expect(first.map((draw) => canonical(draw.args))).toStrictEqual(second.map((draw) => canonical(draw.args)));
    expect(new Set(first.map((draw) => canonical(draw.args))).size).toBe(first.length);
    expect(first.length).toBeGreaterThan(plan.runs / 2);
    const ids = new Set(plan.params.flatMap((p) => p.specs.map((planned) => planned.id)));
    expect(first.every((draw) => draw.args.length === 2 && draw.specIds.every((id) => ids.has(id)))).toBe(true);
    expect(first.some((draw) => decode(draw.args[1] ?? null) === 8)).toBe(true);
  });

  it('gives a different list for another function and smaller candidates that keep the other arguments', () => {
    const plan = planInputs(pairOf('a', [param('n', { kind: 'number' }), param('s', { kind: 'string' })]));
    const other = planInputs(pairOf('b', [param('n', { kind: 'number' }), param('s', { kind: 'string' })]));
    expect(plan.seed).not.toBe(other.seed);
    expect(canonical(generate(plan).map((draw) => draw.args))).not.toBe(canonical(generate(other).map((draw) => draw.args)));

    const big = generate(plan).find((draw) => typeof draw.args[0] === 'number' && Math.abs(draw.args[0]) > 10 && draw.args[1] !== '');
    const smaller = big?.smaller() ?? [];
    expect(smaller.length).toBeGreaterThan(0);
    expect(smaller.every((draw) => draw.args[0] === big?.args[0] || draw.args[1] === big?.args[1])).toBe(true);
    expect(smaller.map((draw) => canonical(draw.args))).toStrictEqual((big?.smaller() ?? []).map((draw) => canonical(draw.args)));
  });
});
