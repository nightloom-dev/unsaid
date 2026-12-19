/** The real bundler and the real sandbox on our own fixtures (no pull request code): network, time limit, surroundings, traps. */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { Socket } from 'node:net';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Outcome } from '@unsaid/core';
import { both, call, fixture, openEngine, start } from './engine.ts';

const PROBE = 'src/probe.ts';
const STATE = 'src/state.ts';
const files = {
  [PROBE]: fixture('e2e/fixtures/sandbox/probe.ts'),
  [STATE]: fixture('e2e/fixtures/sandbox/state.ts'),
  'src/broken.ts': fixture('e2e/fixtures/sandbox/broken.ts'),
  'src/loads-network.ts': fixture('e2e/fixtures/sandbox/loads-network.ts'),
  'src/forge.ts': fixture('e2e/fixtures/sandbox/forge.ts'),
  'src/broken-large.ts': fixture('e2e/fixtures/sandbox/broken-large.ts'),
};
const returned = (value: unknown): Outcome => ({ kind: 'return', value: value as never });
const blocked = (code: string, detail: string) => ({ kind: 'blocked', reason: { code, detail } });

test.beforeEach(async ({ page }) => openEngine(page));

/** A WebSocket server on 127.0.0.1:5292 that accepts every upgrade and remembers it: the control for the socket probes. */
async function socketServer() {
  const upgrades: string[] = [];
  const sockets = new Set<Socket>();
  const server = createServer((_request, response) => response.writeHead(404).end());
  server.on('upgrade', (request, socket: Socket) => {
    upgrades.push(request.url ?? '');
    sockets.add(socket);
    const accept = createHash('sha1').update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  });
  await new Promise<void>((resolve) => server.listen(5292, '127.0.0.1', resolve));
  const close = () => new Promise<void>((resolve) => (sockets.forEach((s) => s.destroy()), server.close(() => resolve())));
  return { url: 'ws://127.0.0.1:5292/probe', upgrades, close };
}

test('values cross as codec values, errors and thrown values are outcomes', async ({ page }) => {
  expect(await start(page, both(files), STATE, ['echo', 'fail'])).toBeNull();
  const values = [{ $: 'date', iso: '2024-02-29T00:00:00.000Z' }, { $: 'bytes', type: 'Uint8Array', values: [1, 255] }, { $: 'bigint', value: '-7' }, { $$a: { $: 'nan' } }];
  expect(await call(page, 'old', STATE, 'echo', values.map((v) => [v]))).toStrictEqual(values.map(returned));
  expect(await call(page, 'new', STATE, 'fail', [['error'], ['object']])).toStrictEqual([
    { kind: 'throw', name: 'RangeError', message: 'out of range' },
    { kind: 'throw', name: 'Thrown', message: '{ kind: "object" }' },
  ]);
});

test('the sandbox has no network: every API is cut off and nothing reaches the server (AC-09)', async ({ page, context }) => {
  const hits: string[] = [];
  await context.route('**/probe/**', (route) => (hits.push(route.request().url()), route.fulfill({ status: 200, body: '/* probe */', headers: { 'access-control-allow-origin': '*' } })));
  const socket = await socketServer();
  try {
    // Control: a Worker of the app page (no sandbox policy) does reach the route and the socket server, so a zero below means blocked.
    const control = await page.evaluate(async (socketUrl) => {
      const code = `fetch(location.origin.replace('blob:', '') + '/probe/control').then(
        (r) => { const ws = new WebSocket(${JSON.stringify(socketUrl)}); ws.onopen = () => (ws.close(), postMessage([r.status, 'open'])); ws.onerror = () => postMessage([r.status, 'error']); },
        (e) => postMessage(String(e)))`;
      const worker = new Worker(URL.createObjectURL(new Blob([code])));
      return new Promise((resolve) => (worker.onmessage = (e) => (worker.terminate(), resolve(e.data))));
    }, socket.url);
    expect([control, hits.length, socket.upgrades.length]).toStrictEqual([[200, 'open'], 1, 1]);
    hits.length = 0;
    socket.upgrades.length = 0;
    await probeAll(page, socket.url);
    expect([hits, socket.upgrades]).toStrictEqual([[], []]);
  } finally {
    await socket.close();
  }
});

async function probeAll(page: Page, socketUrl: string): Promise<void> {
  // fetchAround (a prototype method) and nested (a Worker the code starts, which has no traps) go around the traps:
  // for them only the frame's policy stands between the code and the route.
  const names = ['fetchUrl', 'fetchCaught', 'fetchAround', 'nested', 'xhr', 'webSocket', 'eventSource', 'scripts', 'dynamicImport'];
  expect(await start(page, both(files), PROBE, names, { callTimeoutMs: 3000 })).toBeNull();
  const url = new URL('/probe/x.js', page.url()).href;
  const outcomes = await Promise.all(names.map((name) => call(page, 'old', PROBE, name, [[url, socketUrl]])));
  expect(outcomes.flat()).toStrictEqual([
    blocked('network', 'fetch'),
    blocked('network', 'fetch'),
    blocked('network', 'fetch'),
    returned({ fetch: 'cut', xhr: 'cut', importScripts: 'cut', webSocket: 'cut', eventSource: 'cut' }),
    blocked('network', 'XMLHttpRequest'),
    blocked('network', 'WebSocket'),
    blocked('network', 'EventSource'),
    blocked('network', 'importScripts'),
    blocked('network', 'dynamic import'),
  ]);
  await page.waitForTimeout(500);
}

test('forged messages and huge values never reach the host as objects; the page stays responsive', async ({ page }) => {
  const FORGE = 'src/forge.ts';
  const names = ['forgeDag', 'forgeCycle', 'forgePort', 'forgeDirect', 'listen', 'returnDag', 'huge', 'small'];
  expect(await start(page, both(files), FORGE, names, { callTimeoutMs: 5000 })).toBeNull();
  const oversize = { kind: 'throw', name: 'Sandbox', message: 'outcome too large or malformed' };
  const t0 = Date.now();
  // The global channel is trapped, also when reached through the prototype chain; the private port is out of reach.
  for (const name of ['forgeDag', 'forgeCycle', 'forgePort', 'forgeDirect']) {
    expect([name, await call(page, 'old', FORGE, name, [[]])]).toStrictEqual([name, [blocked('dom', 'postMessage')]]);
  }
  expect(await call(page, 'old', FORGE, 'listen', [[]])).toStrictEqual([blocked('dom', 'onmessage')]);
  expect(await call(page, 'old', FORGE, 'huge', [[2 ** 20], [2 ** 28], [10]])).toStrictEqual([oversize, oversize, returned('x'.repeat(10))]);
  const [dag] = await call(page, 'new', FORGE, 'returnDag', [[]]);
  expect(dag?.kind === 'return' || JSON.stringify(dag) === JSON.stringify(oversize)).toBe(true);
  expect(await call(page, 'old', FORGE, 'small', [[], []])).toStrictEqual([returned(1), returned(1)]);
  expect(await page.evaluate(() => 1 + 1)).toBe(2);
  expect(Date.now() - t0).toBeLessThan(20_000);
});

test('patched prototypes never see the private port or an outcome: data getter, MessagePort postMessage, toJSON', async ({ page }) => {
  const FORGE = 'src/forge.ts';
  expect(await start(page, both(files), FORGE, ['patchData', 'patchPost', 'patchToJSON', 'patchHits', 'small'], { callTimeoutMs: 5000 })).toBeNull();
  for (const name of ['patchData', 'patchPost', 'patchToJSON']) {
    expect(await call(page, 'old', FORGE, name, [[]])).toStrictEqual([returned('patched')]);
    expect(await call(page, 'old', FORGE, 'small', [[], []])).toStrictEqual([returned(1), returned(1)]);
  }
  expect(await call(page, 'old', FORGE, 'patchHits', [[]])).toStrictEqual([returned(0)]);
});

test('patched promises, matchers and timers cannot rewrite an outcome or carry a timer into the next call', async ({ page }) => {
  const FORGE = 'src/forge.ts';
  const names = ['patchThen', 'patchPromiseConstructor', 'patchMatchers', 'patchTimers', 'patchSpecies', 'patchDescriptors', 'add', 'reachCaught', 'failPlain', 'leaveTimer', 'lateCount', 'small'];
  expect(await start(page, both(files), FORGE, names, { callTimeoutMs: 5000 })).toBeNull();
  for (const name of ['patchThen', 'patchPromiseConstructor']) {
    expect(await call(page, 'old', FORGE, name, [[]])).toStrictEqual([returned('patched')]);
    expect([name, await call(page, 'old', FORGE, 'reachCaught', [[]])]).toStrictEqual([name, [blocked('network', 'fetch')]]);
    expect(await call(page, 'old', FORGE, 'small', [[], []])).toStrictEqual([returned(1), returned(1)]);
  }
  expect(await call(page, 'old', FORGE, 'patchMatchers', [[]])).toStrictEqual([returned('patched')]);
  expect(await call(page, 'old', FORGE, 'failPlain', [[]])).toStrictEqual([{ kind: 'throw', name: 'TypeError', message: 'boom' }]);
  expect(await call(page, 'old', FORGE, 'reachCaught', [[]])).toStrictEqual([blocked('network', 'fetch')]);
  expect(await call(page, 'old', FORGE, 'patchTimers', [[]])).toStrictEqual([returned('patched')]);
  expect(await call(page, 'old', FORGE, 'leaveTimer', [[]])).toStrictEqual([returned('set')]);
  await page.waitForTimeout(100);
  expect(await call(page, 'old', FORGE, 'lateCount', [[]])).toStrictEqual([returned(0)]);
  // The array iterator is patched now too: an error still reads as itself.
  expect(await call(page, 'old', FORGE, 'failPlain', [[]])).toStrictEqual([{ kind: 'throw', name: 'TypeError', message: 'boom' }]);
  // A species that throws: the runtime's `then` never asks for it.
  expect(await call(page, 'old', FORGE, 'patchSpecies', [[]])).toStrictEqual([returned('patched')]);
  expect(await call(page, 'old', FORGE, 'small', [[]])).toStrictEqual([returned(1)]);
  expect(await call(page, 'old', FORGE, 'reachCaught', [[]])).toStrictEqual([blocked('network', 'fetch')]);
  // An inherited `get` on every object: the runtime's descriptors have no prototype, so a call's timer is still kept and cleared.
  expect(await call(page, 'old', FORGE, 'patchDescriptors', [[]])).toStrictEqual([returned('patched')]);
  expect(await call(page, 'old', FORGE, 'leaveTimer', [[]])).toStrictEqual([returned('set')]);
  await page.waitForTimeout(100);
  expect(await call(page, 'old', FORGE, 'lateCount', [[]])).toStrictEqual([returned(0)]);
  // `patchTimers` left a setter on `Array.prototype[0]`: a later call still gets all its arguments.
  expect(await call(page, 'old', FORGE, 'add', [[2, 3], [40, 2]])).toStrictEqual([returned(5), returned(42)]);
});

test('the frame checks its policy before it runs anything, and refuses one that lets a Worker reach the network', async ({ page }) => {
  const hello = (extra: string) =>
    page.evaluate((extra) => window.engine.frameHello((hash) => window.engine.frameCsp(hash) + extra), extra) as Promise<unknown>;
  expect(await hello('')).toStrictEqual({ id: 0 });
  expect(await hello('; connect-src data:')).toStrictEqual({ id: 0, refused: 'a Worker reached the network' });
  expect(await hello('; connect-src *')).toStrictEqual({ id: 0, refused: 'a Worker reached the network' });
  expect(await hello('; connect-src https:')).toStrictEqual({ id: 0, refused: 'a Worker reached the network' });
});

test('eval, the DOM, Node globals and location are blocked with their reason', async ({ page }) => {
  expect(await start(page, both(files), PROBE, ['indirectEval', 'newFunction', 'useDocument', 'useProcess', 'useLocation'])).toBeNull();
  const run = (name: string, args: string[]) => call(page, 'new', PROBE, name, [args]);
  expect([
    ...(await run('indirectEval', ['1 + 1'])),
    ...(await run('newFunction', ['return 1'])),
    ...(await run('useDocument', [])),
    ...(await run('useProcess', [])),
    ...(await run('useLocation', [])),
  ]).toStrictEqual([blocked('eval', 'eval'), blocked('eval', 'eval'), blocked('dom', 'document'), blocked('node-builtin', 'process'), blocked('dom', 'location')]);
});

test('a call over the time limit is a timeout; the Worker is replaced and the batch goes on (AC-10)', async ({ page }) => {
  expect(await start(page, both(files), STATE, ['count', 'hang', 'never'], { callTimeoutMs: 300 })).toBeNull();
  expect(await call(page, 'old', STATE, 'count', [[], []])).toStrictEqual([returned(1), returned(2)]);
  const t0 = Date.now();
  expect(await call(page, 'old', STATE, 'hang', [['ab'], ['hang'], ['abc']])).toStrictEqual([returned(2), { kind: 'timeout' }, returned(3)]);
  expect(Date.now() - t0).toBeLessThan(3000);
  // The fresh Worker starts with fresh module state; the other side kept its Worker.
  expect(await call(page, 'old', STATE, 'count', [[]])).toStrictEqual([returned(1)]);
  expect(await call(page, 'new', STATE, 'never', [[]])).toStrictEqual([{ kind: 'timeout' }]);
  expect(await page.evaluate(() => 1 + 1)).toBe(2);
});

test('a batch stops replacing its Worker after the second timeout; the next batch gets a fresh one', async ({ page }) => {
  expect(await start(page, both(files), STATE, ['count', 'hang'], { callTimeoutMs: 300 })).toBeNull();
  const t0 = Date.now();
  const outcomes = await call(page, 'old', STATE, 'hang', [['ab'], ...Array.from({ length: 49 }, () => ['hang'])]);
  expect(outcomes).toStrictEqual([returned(2), ...Array.from({ length: 49 }, () => ({ kind: 'timeout' }))]);
  expect(Date.now() - t0).toBeLessThan(3000);
  expect(await call(page, 'old', STATE, 'count', [[], []])).toStrictEqual([returned(1), returned(2)]);
});

test('a module that throws while loading answers that for every call', async ({ page }) => {
  expect(await start(page, both(files), 'src/broken.ts', ['read'])).toBeNull();
  const [first] = await call(page, 'old', 'src/broken.ts', 'read', [[], []]);
  expect(first).toMatchObject({ kind: 'throw', name: 'SyntaxError' });
  expect(await start(page, both(files), 'src/loads-network.ts', ['ready'])).toBeNull();
  expect(await call(page, 'new', 'src/loads-network.ts', 'ready', [[]])).toStrictEqual([blocked('network', 'fetch')]);
  // A 200 KB load failure repeated for 50 inputs keeps to the 4 MB batch cap: 20 copies, then the stand-in.
  expect(await start(page, both(files), 'src/broken-large.ts', ['read'])).toBeNull();
  const outcomes = await call(page, 'old', 'src/broken-large.ts', 'read', Array.from({ length: 50 }, () => []));
  const kinds = outcomes.map((o) => (o.kind === 'throw' ? o.name : o.kind));
  expect(kinds).toStrictEqual([...Array.from({ length: 20 }, () => 'Error'), ...Array.from({ length: 30 }, () => 'Sandbox')]);
});

for (const [timezoneId, locale] of [
  ['Asia/Tokyo', 'ja-JP'],
  ['America/Los_Angeles', 'de-DE'],
]) {
  test.describe(`in ${timezoneId}, ${locale}`, () => {
    test.use({ timezoneId, locale });
    test('the surroundings are fixed: the same values twice, on both sides, in any zone (AC-11)', async ({ page }) => {
      const stamps = async () => {
        expect(await start(page, both(files), STATE, ['stamp'])).toBeNull();
        return [...(await call(page, 'old', STATE, 'stamp', [[], []])), ...(await call(page, 'new', STATE, 'stamp', [[]]))];
      };
      const [first, ...rest] = [...(await stamps()), ...(await stamps())];
      expect(rest).toStrictEqual([first, first, first, first, first]);
      const env = await page.evaluate(() => window.exec!.env());
      expect((first as { value: unknown[] }).value.slice(0, 14)).toStrictEqual(
        [
          env.frozenNow,
          '2026-01-01T00:00:00.000Z',
          'Thu Jan 01 2026 00:00:00 GMT+0000 (Coordinated Universal Time)',
          'Thu Jan 01 2026 00:00:00 GMT+0000 (Coordinated Universal Time)',
          '2024-03-01T00:00:00.000Z',
          Date.UTC(2024, 2, 10, 2, 30),
          Date.UTC(2024, 0, 2, 10),
          12,
          0,
          '1/1/1970, 12:00:00 AM',
          'UTC',
          '1/1/1970',
          '1,234.5',
          'en-US',
        ],
      );
      expect((first as { value: unknown[] }).value.slice(20)).toStrictEqual([
        0,
        env.frozenNow,
        'UTC',
        '2026-01-01',
        '2026-01-01T00:00:00+00:00[UTC]',
        '1/1/1970, 12:00:00 AM',
        '1/1/2026',
        '12:00:00 AM',
        0,
        0,
      ]);
      expect(env).toMatchObject({ timeZone: 'UTC', locale: 'en-US' });
    });
  });
}
