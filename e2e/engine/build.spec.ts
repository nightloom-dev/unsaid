/** The real bundler on our own fixture repo: relative `.js` → `.ts`, tsconfig paths with a re-export, npm at an exact version, the npm flag, Node built-ins. */
import { expect, test } from '@playwright/test';
import { both, call, openEngine, start } from './engine.ts';

const REPO = {
  'package.json': JSON.stringify({ dependencies: { 'tiny-sum': '^1.2.3', 'date-fns': '^4.1.0' } }),
  'tsconfig.json': '{\n  // paths as H3 has them\n  "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["./*"] }, },\n}',
  'lib/format.ts': 'export function formatCents(amount: number): string { return amount.toFixed(2); }',
  'lib/payments.ts': "export { formatCents } from '@/lib/format';\nexport { half } from './math.js';",
  'lib/math.ts': 'export const half = (n: number): number => n / 2;',
  'lib/total.ts': "import { sum } from 'tiny-sum';\nexport const total = (xs: number[]): number => sum(xs);",
  'lib/disk.ts': "import { readFileSync } from 'node:fs';\nexport const size = (p: string): number => readFileSync(p).length;",
  'lib/days.ts': "import { isValid, parse } from 'date-fns';\nexport const valid = (text: string): boolean => isValid(parse(text, 'yyyy-MM-dd', new Date()));",
};

test.beforeEach(async ({ page }) => openEngine(page));

test('a re-export through a tsconfig alias and a ./x.js import of a .ts file build and run', async ({ page }) => {
  expect(await start(page, both(REPO), 'lib/payments.ts', ['formatCents', 'half'])).toBeNull();
  expect(await call(page, 'old', 'lib/payments.ts', 'formatCents', [[416.666]])).toStrictEqual([{ kind: 'return', value: '416.67' }]);
  expect(await call(page, 'new', 'lib/payments.ts', 'half', [[3]])).toStrictEqual([{ kind: 'return', value: 1.5 }]);
});

test('an npm import is one module from jsDelivr at the exact lowest version of the range (INV-9)', async ({ page, context }) => {
  const asked: string[] = [];
  await context.route('https://cdn.jsdelivr.net/npm/**', (route) => {
    asked.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'export const sum = (xs) => xs.reduce((a, b) => a + b, 0);' });
  });
  expect(await start(page, both(REPO), 'lib/total.ts', ['total'])).toBeNull();
  expect(asked).toStrictEqual(['https://cdn.jsdelivr.net/npm/tiny-sum@1.2.3/+esm']);
  expect(await page.evaluate(() => window.built?.map((b) => b.resolved))).toStrictEqual([[{ pkg: 'tiny-sum', version: '1.2.3' }], [{ pkg: 'tiny-sum', version: '1.2.3' }]]);
  expect(await call(page, 'old', 'lib/total.ts', 'total', [[[1, 2, 3]]])).toStrictEqual([{ kind: 'return', value: 6 }]);
});

test('with npm imports off, or with a Node built-in, the build is an honest "cannot run"', async ({ page }) => {
  const unresolved = { code: 'import-unresolved', detail: 'imports tiny-sum' };
  expect(await start(page, both(REPO), 'lib/total.ts', ['total'], { npmImports: false })).toStrictEqual([unresolved, unresolved]);
  const builtin = { code: 'node-builtin', detail: 'fs' };
  expect(await start(page, both(REPO), 'lib/disk.ts', ['size'])).toStrictEqual([builtin, builtin]);
  const missing = { code: 'import-unresolved', detail: './nowhere' };
  const lost = { ...REPO, 'lib/lost.ts': "import { x } from './nowhere';\nexport const f = (): number => x;" };
  expect(await start(page, both(lost), 'lib/lost.ts', ['f'])).toStrictEqual([missing, missing]);
});

test('date-fns 4.1.0 from the real jsDelivr runs in the sandbox @net', async ({ page }) => {
  expect(await start(page, both(REPO), 'lib/days.ts', ['valid'])).toBeNull();
  expect(await page.evaluate(() => window.built?.[0]?.resolved)).toStrictEqual([{ pkg: 'date-fns', version: '4.1.0' }]);
  expect(await call(page, 'old', 'lib/days.ts', 'valid', [['2024-02-29'], ['2024-02-30']])).toStrictEqual([
    { kind: 'return', value: true },
    { kind: 'return', value: false },
  ]);
});
