import { decode, encode, show } from '@unsaid/codec';
import type { Encoded } from '@unsaid/codec';
import { describe, expect, it } from 'vitest';
import type { CannotRun, FunctionPair } from '../functions.ts';
import type { Executor, Outcome, RunEnv } from '../run.ts';
import { diffRun, probe } from './index.ts';

/** Any local function of the test; arguments arrive decoded. */
type Local = (...args: never[]) => unknown;

const ENV: RunEnv = { timeZone: 'Europe/Kyiv', locale: 'en-US', frozenNow: 1_797_000_000_000 };
/** Thrown by a local function to play a call that never ends. */
const NEVER_ENDS = Symbol('never ends');

/** Thrown by a local function to play a call the sandbox cut off. */
class Cut {
  reason: CannotRun;
  constructor(reason: CannotRun) {
    this.reason = reason;
  }
}

function callLocal(fn: Local, args: Encoded[]): Outcome {
  try {
    return { kind: 'return', value: encode((fn as (...a: unknown[]) => unknown)(...args.map(decode))) };
  } catch (thrown) {
    if (thrown === NEVER_ENDS) return { kind: 'timeout' };
    if (thrown instanceof Cut) return { kind: 'blocked', reason: thrown.reason };
    if (thrown instanceof Error) return { kind: 'throw', name: thrown.name, message: thrown.message };
    return { kind: 'throw', name: 'Thrown', message: show(encode(thrown)) };
  }
}

/** An in-process executor over two local functions. `log` gets one line per call; `tick` runs once per call. */
function fakeExecutor(old: Local, next: Local, log: string[] = [], tick: () => void = () => {}): Executor {
  const sides = { old, new: next };
  return {
    env: () => Promise.resolve(ENV),
    call: (side, functionId, batch) => {
      tick();
      log.push(`${side} ${functionId} ${batch.map((args) => args.map(show).join(' ')).join('|')}`);
      return Promise.resolve(batch.map((args) => callLocal(sides[side], args)));
    },
    dispose: () => {},
  };
}

const clock = (): { now: () => number; advance: (ms: number) => void } => {
  let t = 1000;
  return { now: () => t, advance: (ms) => void (t += ms) };
};
const inputsOf = (...rows: unknown[][]): Encoded[][] => rows.map((row) => row.map(encode));

// Two brightness functions of our own: one lets the typed array cut the fraction off, one rounds the step first.
const brightness = (round: boolean) => (data: Uint8Array, amount: number) => {
  const step = Math.max(-1, Math.min(1, amount)) * 255;
  return data.map((level, i) => (i % 4 === 3 ? level : Math.max(0, Math.min(255, level + (round ? Math.round(step) : step)))));
};

// Two CSV line splitters of our own: a comma splits when the count of quotes before it (old) or after it (new) is even.
const splitCsv = (countAfter: boolean) => (line: string) => {
  const chars = [...line];
  const quotes = (part: string[]): number => part.filter((char) => char === '"').length;
  const fields = [''];
  chars.forEach((char, i) => {
    const counted = countAfter ? chars.slice(i + 1) : chars.slice(0, i);
    if (char === ',' && quotes(counted) % 2 === 0) fields.push('');
    else if (char !== '"') fields[fields.length - 1] += char;
  });
  return fields;
};

describe('diffRun', () => {
  it('finds the inputs where two brightness functions differ and counts the rest as agreed', async () => {
    const pixel = new Uint8Array([100, 100, 100, 255]);
    const inputs = inputsOf([pixel, 0.25], [pixel, 0.2], [pixel, -1], [pixel, 0.5], [pixel, 0]);
    const result = await diffRun('brightness', inputs, fakeExecutor(brightness(false), brightness(true)), clock());

    expect(result.stopped).toBe('done');
    expect([result.inputsRun, result.agreed]).toStrictEqual([5, 3]);
    expect(result.divergences.map((d) => d.index)).toStrictEqual([0, 3]);
    expect(result.divergences[0]).toStrictEqual({
      index: 0,
      args: inputs[0],
      old: { kind: 'return', value: { $: 'bytes', type: 'Uint8Array', values: [163, 163, 163, 255] } },
      new: { kind: 'return', value: { $: 'bytes', type: 'Uint8Array', values: [164, 164, 164, 255] } },
    });
    expect(result.env).toStrictEqual(ENV);
  });

  it('finds the odd-quote lines where two CSV splitters differ', async () => {
    const lines = ['a,b,c', 'a,"b,c",d', 'a,"b,c', '1200,2" hail,Dallas', '', '"'];
    const result = await diffRun(
      'split',
      lines.map((line) => [line]),
      fakeExecutor(splitCsv(false), splitCsv(true)),
      clock(),
    );

    expect(result.divergences.map((d) => decode(d.args[0] ?? null))).toStrictEqual(['a,"b,c', '1200,2" hail,Dallas']);
    expect(result.divergences[0]?.old).toStrictEqual({ kind: 'return', value: ['a', 'b,c'] });
    expect(result.divergences[0]?.new).toStrictEqual({ kind: 'return', value: ['a,b', 'c'] });
    expect([result.inputsRun, result.agreed]).toStrictEqual([6, 4]);
  });

  it('treats a throw and a timeout as outcomes to compare, not as failures of the run', async () => {
    const first = (list: number[]): unknown => list[0];
    const firstStrict = (list: number[]): unknown => {
      if (list.length === 0) throw new RangeError('empty list');
      if (list[0] === 7) throw NEVER_ENDS;
      if (list[0] === 8) throw 'plain text';
      return list[0];
    };
    const both = (list: number[]): unknown => {
      if (list.length === 0) throw new RangeError('empty list');
      if (list[0] === 7) throw NEVER_ENDS;
      return list[0];
    };

    const result = await diffRun('first', inputsOf([[1]], [[]], [[7]], [[8]], [[2]]), fakeExecutor(first, firstStrict), clock());
    expect(result.stopped).toBe('done');
    expect([result.inputsRun, result.agreed]).toStrictEqual([5, 2]);
    expect(result.divergences.map((d) => [d.index, d.old, d.new])).toStrictEqual([
      [1, { kind: 'return', value: { $: 'undefined' } }, { kind: 'throw', name: 'RangeError', message: 'empty list' }],
      [2, { kind: 'return', value: 7 }, { kind: 'timeout' }],
      [3, { kind: 'return', value: 8 }, { kind: 'throw', name: 'Thrown', message: '"plain text"' }],
    ]);

    const agreeing = await diffRun('first', inputsOf([[]], [[7]], [[3]]), fakeExecutor(both, both), clock());
    expect([agreeing.inputsRun, agreeing.agreed, agreeing.divergences.length]).toStrictEqual([3, 3, 0]);
  });

  it('sends batches in order, both sides per batch, and the first batch twice', async () => {
    const log: string[] = [];
    const double = (n: number): number => n * 2;
    let seen = 0;
    const result = await diffRun('f', inputsOf([1], [2], [3], [4], [5]), fakeExecutor(double, double, log), {
      ...clock(),
      budget: { batchSize: 2 },
      onBatch: (inputsRun) => {
        expect(inputsRun).toBeGreaterThan(seen);
        seen = inputsRun;
      },
    });

    expect(log).toStrictEqual(['old f 1|2', 'new f 1|2', 'old f 1|2', 'new f 1|2', 'old f 3|4', 'new f 3|4', 'old f 5', 'new f 5']);
    expect([seen, result.inputsRun, result.agreed]).toStrictEqual([5, 5, 5]);
  });

  it('stops at the input budget', async () => {
    const log: string[] = [];
    const inputs = inputsOf(...Array.from({ length: 10 }, (_, i) => [i]));
    const result = await diffRun('f', inputs, fakeExecutor(Math.abs, Math.abs, log), {
      ...clock(),
      budget: { maxInputs: 3, batchSize: 2 },
    });

    expect([result.stopped, result.inputsRun, result.agreed]).toStrictEqual(['max-inputs', 3, 3]);
    expect(log.at(-1)).toBe('new f 2');
  });

  it('stops at the time budget, measured only by the injected clock', async () => {
    const time = clock();
    const inputs = inputsOf(...Array.from({ length: 10 }, (_, i) => [i]));
    const exec = fakeExecutor(Math.abs, Math.abs, [], () => time.advance(100));
    const result = await diffRun('f', inputs, exec, { now: time.now, budget: { maxMs: 500, batchSize: 2 } });

    // Batch 1 with its replay costs 400 ms, batch 2 brings the clock to 600 ms, so batch 3 never starts.
    expect([result.stopped, result.inputsRun, result.ms]).toStrictEqual(['max-ms', 4, 600]);
  });

  it('turns a side that answers differently to the same input twice into "cannot run: hidden state"', async () => {
    let calls = 0;
    const counting = (): number => (calls += 1);
    const constant = (): number => 1;
    const result = await diffRun('f', inputsOf([], [], []), fakeExecutor(constant, counting), clock());

    expect(result.stopped).toBe('cannot-run');
    expect(result.cannotRun?.code).toBe('hidden-state');
    expect(result.cannotRun?.detail).toContain('new version');
    expect(result.divergences).toStrictEqual([]);
  });

  it('does not read a timeout that happens once as hidden state', async () => {
    const slowOnce = (): ((n: number) => number) => {
      let cold = true;
      return (n) => {
        if (cold) {
          cold = false;
          throw NEVER_ENDS;
        }
        return n;
      };
    };
    const result = await diffRun('f', inputsOf([1], [2]), fakeExecutor(slowOnce(), slowOnce()), clock());
    expect([result.stopped, result.cannotRun, result.agreed]).toStrictEqual(['done', undefined, 2]);
  });

  it('sees a changed error message as a difference', async () => {
    const failing = (message: string) => (): never => {
      throw new RangeError(message);
    };
    const result = await diffRun('f', inputsOf([1]), fakeExecutor(failing('empty list'), failing('list is empty')), clock());
    expect(result.divergences.map((d) => [d.old, d.new])).toStrictEqual([
      [
        { kind: 'throw', name: 'RangeError', message: 'empty list' },
        { kind: 'throw', name: 'RangeError', message: 'list is empty' },
      ],
    ]);
  });

  it('ends the run with the reason of a blocked call', async () => {
    const log: string[] = [];
    const reason: CannotRun = { code: 'network', detail: 'fetch' };
    const pure = (n: number): number => n;
    const reaching = (n: number): number => {
      if (n === 3) throw new Cut(reason);
      return n;
    };
    const result = await diffRun('f', inputsOf([1], [2], [3], [4], [5], [6]), fakeExecutor(pure, reaching, log), {
      ...clock(),
      budget: { batchSize: 2 },
    });

    expect([result.stopped, result.cannotRun, result.inputsRun]).toStrictEqual(['cannot-run', reason, 4]);
    expect(result.divergences).toStrictEqual([]);
    expect(log.at(-1)).toBe('new f 3|4');
  });

  it('rejects when the executor rejects or returns the wrong number of outcomes', async () => {
    const lost: Executor = { ...fakeExecutor(Math.abs, Math.abs), call: () => Promise.reject(new Error('sandbox lost')) };
    await expect(diffRun('f', inputsOf([1]), lost, clock())).rejects.toThrow('sandbox lost');
    const short: Executor = { ...fakeExecutor(Math.abs, Math.abs), call: () => Promise.resolve([]) };
    await expect(diffRun('f', inputsOf([1]), short, clock())).rejects.toThrow('0 and 0 outcomes for 1 inputs');
  });

  it('runs nothing for an empty list', async () => {
    const log: string[] = [];
    const result = await diffRun('f', [], fakeExecutor(Math.abs, Math.abs, log), clock());
    expect([result.stopped, result.inputsRun, log.length]).toStrictEqual(['done', 0, 0]);
  });
});

describe('probe', () => {
  it('runs one input on both sides and says whether they agree', async () => {
    const pair: FunctionPair = {
      id: 'src/image.ts#adjustBrightness',
      name: 'adjustBrightness',
      old: { path: 'src/image.ts', exportName: 'adjustBrightness' },
      new: { path: 'src/image.ts', exportName: 'adjustBrightness' },
      tier: 1,
      async: false,
      params: [
        { name: 'data', shape: { kind: 'bytes', type: 'Uint8Array' }, optional: false, typeText: 'Uint8Array' },
        { name: 'amount', shape: { kind: 'number' }, optional: false, typeText: 'number' },
      ],
      oldText: '',
      newText: '',
      literals: { numbers: [255], strings: [] },
    };
    const exec = fakeExecutor(brightness(false), brightness(true));
    const pixel = new Uint8Array([100, 100, 100, 255]);

    const differs = await probe(pair, [encode(pixel), 0.25], exec);
    expect(differs.same).toBe(false);
    expect(differs.old).toStrictEqual({ kind: 'return', value: encode(new Uint8Array([163, 163, 163, 255])) });
    expect(differs.new).toStrictEqual({ kind: 'return', value: encode(new Uint8Array([164, 164, 164, 255])) });
    expect((await probe(pair, [encode(pixel), 0.2], exec)).same).toBe(true);
  });
});
