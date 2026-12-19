// Test data and fakes for the server tests: a Map store, a scripted model, an offline GitHub, and a handler built on them.
import { screenEventSchema } from '../../../packages/api/src/index.ts';
import type { FunctionBrief, GroupBrief, PrText, ScreenEvent } from '../../../packages/api/src/index.ts';
import { createHandler } from '../index.ts';
import type { Deps } from '../index.ts';
import type { Call, Model } from '../model/index.ts';
import type { Store } from '../store/index.ts';

export const ORIGIN = 'https://unsaid.example';

export const SHA_B = '0123456789abcdef0123456789abcdef01234567';
export const PR = { owner: 'cross-org', repo: 'image', number: 74 };

export const FN: FunctionBrief = {
  id: 'src/utils/image_processing.ts#adjustBrightness',
  name: 'adjustBrightness',
  path: 'src/utils/image_processing.ts',
  params: [
    { name: 'data', typeText: 'Uint8ClampedArray', optional: false, kind: 'bytes' },
    { name: 'amount', typeText: 'number', optional: false, kind: 'number' },
  ],
  oldText: 'export function adjustBrightness(data, amount) {\n  return data;\n}',
  newText: 'export function adjustBrightness(data, amount) {\n  return data.map((v) => Math.ceil(v * amount));\n}',
};

export const GROUP: GroupBrief = {
  id: '7c1e0a42',
  functionId: FN.id,
  kind: 'number-changed',
  path: '$[]',
  count: 41,
  minimal: {
    args: [{ $: 'bytes', type: 'Uint8ClampedArray', values: [100, 100, 100, 255] }, 1.635],
    old: { kind: 'return', value: { $: 'bytes', type: 'Uint8ClampedArray', values: [163, 163, 163, 255] } },
    new: { kind: 'return', value: { $: 'bytes', type: 'Uint8ClampedArray', values: [164, 164, 164, 255] } },
    specIds: ['data:type0', 'amount:model0'],
  },
  holds: ['amount is not an integer'],
};

export const TEXT: PrText = {
  title: 'Speed up brightness',
  body: 'Uses a lookup table. No user-facing behavioral changes.',
  commits: [{ sha: SHA_B, message: 'Precompute the brightness table' }],
};

export function memoryStore(): Store & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
  };
}

/** One scripted answer per call, in order; an Error is thrown instead of answered. The last answer repeats. */
type Script = (unknown | Error)[];

export interface FakeModel extends Model {
  calls: Call[];
}

export function fakeModel({ json = [], stream = [] }: { json?: Script; stream?: (string[] | Error)[] }): FakeModel {
  const calls: Call[] = [];
  const next = <T>(script: T[]): T | undefined => script[Math.min(calls.length - 1, script.length - 1)];
  return {
    calls,
    async json({ system, user, effort, schema }) {
      calls.push({ system, user, effort });
      const answer = next(json);
      if (answer instanceof Error) throw answer;
      return schema.parse(answer);
    },
    async *stream(call) {
      calls.push(call);
      const pieces = next(stream);
      if (pieces instanceof Error) throw pieces;
      for (const piece of pieces ?? []) {
        if (piece === '<throw>') throw new Error('connection reset');
        yield piece;
      }
    },
  };
}

export function setup(over: Partial<Deps> = {}) {
  const deps: Deps = {
    allowedOrigin: ORIGIN,
    model: null,
    store: memoryStore(),
    limits: { perIp: 5, all: 100 },
    github: {
      fetch: async () => {
        throw new TypeError('fetch failed');
      },
      token: undefined,
    },
    ...over,
  };
  const handle = createHandler(deps);
  const at = (path: string) => `http://localhost${path}`;
  return {
    deps,
    get: (path: string, headers: Record<string, string> = {}) => handle(new Request(at(path), { headers })),
    post: (path: string, body: unknown, headers: Record<string, string> = {}) =>
      handle(
        new Request(at(path), {
          method: 'POST',
          headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
          body: typeof body === 'string' ? body : JSON.stringify(body),
        }),
      ),
  };
}

/** Reads a text/event-stream answer to the end. */
export async function readEvents(response: Response): Promise<ScreenEvent[]> {
  const text = await response.text();
  return text
    .split('\n\n')
    .filter(Boolean)
    .map((frame) => {
      const [event, data] = frame.split('\n');
      const parsed = screenEventSchema.parse(JSON.parse(data?.replace(/^data: /, '') ?? ''));
      if (event !== `event: ${parsed.type}`) throw new Error(`frame ${frame} names another event`);
      return parsed;
    });
}

/** The program the client holds after the events: deltas appended, a reset drops what came before. */
export function programOf(events: ScreenEvent[]): string {
  let text = '';
  for (const event of events) {
    if (event.type === 'reset') text = '';
    if (event.type === 'delta') text += event.text;
  }
  return text;
}
