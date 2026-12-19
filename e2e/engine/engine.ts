/** Helpers of the engine specs: open the harness page, build two sides of a fixture in the page, call the executor. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { Encoded } from '@unsaid/codec';
import type { Executor, FunctionPair, Outcome, Side } from '@unsaid/core';

declare global {
  interface Window {
    exec?: Executor;
    built?: { resolved: { pkg: string; version: string }[]; bytes: number }[];
  }
}

const ROOT = join(import.meta.dirname, '..', '..');

/** A text file of the repo, by path from the root. */
export const fixture = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

/** Opens the harness (served by the web dev server under /@fs/) and waits for `window.engine`. */
export async function openEngine(page: Page): Promise<void> {
  await page.goto(`/@fs${join(ROOT, 'e2e/engine/harness.html')}`);
  await page.waitForFunction(() => window.engine !== undefined, null, { timeout: 60_000 });
}

/** The files of each side, by repo path. */
export interface Sides {
  old: Record<string, string>;
  new: Record<string, string>;
}

/** Builds both sides of `path` in the page and starts an executor over them as `window.exec`. Returns a "cannot run" pair or null. */
export async function start(page: Page, sides: Sides, path: string, exports: string[], opts: { callTimeoutMs?: number; npmImports?: boolean } = {}) {
  return page.evaluate(
    async ({ sides, path, exports, callTimeoutMs, npmImports }) => {
      const { build, createExecutor } = window.engine;
      window.exec?.dispose();
      const read = (side: Side, at: string) => Promise.resolve(sides[side][at] ?? null);
      const snapshot = {} as Parameters<typeof build>[1];
      const [old, next] = await Promise.all((['old', 'new'] as const).map((side) => build(side, snapshot, path, exports, read, { npmImports })));
      if (!old || !next) throw new Error('no build');
      if ('cannotRun' in old || 'cannotRun' in next) return ['cannotRun' in old ? old.cannotRun : null, 'cannotRun' in next ? next.cannotRun : null];
      const site = (name: string) => ({ path, exportName: name });
      const pairs = exports.map((name) => ({ id: `${path}#${name}`, old: site(name), new: site(name) }) as FunctionPair);
      window.exec = await createExecutor(old, next, pairs, { callTimeoutMs: callTimeoutMs ?? 200 });
      window.built = [old, next].map((b) => ({ resolved: b.resolved, bytes: b.bytes }));
      return null;
    },
    { sides, path, exports, callTimeoutMs: opts.callTimeoutMs, npmImports: opts.npmImports },
  );
}

/** One `Executor.call` of `window.exec` for an export of `path`. */
export async function call(page: Page, side: Side, path: string, name: string, batch: unknown[][]): Promise<Outcome[]> {
  const args: { side: Side; id: string; batch: unknown } = { side, id: `${path}#${name}`, batch };
  return (await page.evaluate((a) => window.exec!.call(a.side, a.id, a.batch as Encoded[][]) as Promise<unknown>, args)) as Outcome[];
}

/** The same file on both sides. */
export const both = (files: Record<string, string>): Sides => ({ old: files, new: files });
