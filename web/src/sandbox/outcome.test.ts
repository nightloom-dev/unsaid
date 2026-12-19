import { describe, expect, it } from 'vitest';
import { OUTCOME_CHARS, OVERSIZE } from '../../sandbox/env.ts';
import { parseOutcome } from './outcome.ts';

const nested = (depth: number): unknown => (depth === 0 ? 1 : [nested(depth - 1)]);

describe('parseOutcome', () => {
  it('keeps well-formed outcomes and drops extra keys', () => {
    const value = { $: 'date', iso: null };
    expect(parseOutcome(JSON.stringify({ kind: 'return', value, extra: 1 }))).toStrictEqual({ kind: 'return', value });
    expect(parseOutcome('{"kind":"throw","name":"RangeError","message":"m"}')).toStrictEqual({ kind: 'throw', name: 'RangeError', message: 'm' });
    expect(parseOutcome('{"kind":"timeout","x":[1]}')).toStrictEqual({ kind: 'timeout' });
    expect(parseOutcome('{"kind":"blocked","reason":{"code":"network","detail":"fetch"}}')).toStrictEqual({ kind: 'blocked', reason: { code: 'network', detail: 'fetch' } });
    expect(parseOutcome(JSON.stringify({ kind: 'return', value: nested(100) }))).toMatchObject({ kind: 'return' });
  });

  it('turns everything else into the OVERSIZE outcome', () => {
    for (const text of [
      undefined,
      42,
      { kind: 'timeout' },
      'not json',
      '{"kind":"return"}',
      '{"kind":"won"}',
      '{"kind":"throw","name":1,"message":"m"}',
      '{"kind":"blocked","reason":{"code":"pwned","detail":"x"}}',
      '{"kind":"blocked","reason":{"code":"toString","detail":"x"}}',
      '{"kind":"blocked","reason":{"code":"dom","detail":"whatever the code likes"}}',
      '{"kind":"blocked","reason":{"code":"limit","detail":"fetch"}}',
      '{"kind":"blocked","reason":{"code":"network","detail":"constructor"}}',
      JSON.stringify({ kind: 'return', value: nested(200) }),
      JSON.stringify({ kind: 'return', value: 'x'.repeat(OUTCOME_CHARS) }),
    ]) {
      expect(parseOutcome(text)).toStrictEqual(OVERSIZE);
    }
  });
});
