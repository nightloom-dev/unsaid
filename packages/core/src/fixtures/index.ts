/**
 * Test fixtures of the core: an in-process executor over local functions, a snapshot builder, and five hero pairs.
 * The heroes are our own minimal code with the same kind of change as the hero pull requests; no pull request code is here.
 */
import { readFileSync } from 'node:fs';
import { decode, encode, show } from '../../../codec/src/index.ts';
import type { Encoded } from '../../../codec/src/index.ts';
import type { CannotRun } from '../functions.ts';
import type { FileReader, FileStatus, PrSnapshot } from '../pr.ts';
import type { Executor, Outcome, RunEnv } from '../run.ts';
import * as brightnessNew from './heroes/brightness.new.ts';
import * as brightnessOld from './heroes/brightness.old.ts';
import * as csvNew from './heroes/csv.new.ts';
import * as csvOld from './heroes/csv.old.ts';
import * as currencyNew from './heroes/currency.new.ts';
import * as currencyOld from './heroes/currency.old.ts';
import * as dateNew from './heroes/date.new.ts';
import * as dateOld from './heroes/date.old.ts';
import * as groupNew from './heroes/group.new.ts';
import * as groupOld from './heroes/group.old.ts';

/** Any local function; arguments arrive decoded. */
export type Local = (...args: never[]) => unknown;

export const ENV: RunEnv = { timeZone: 'Europe/Kyiv', locale: 'en-US', frozenNow: 1_797_000_000_000 };
/** Thrown by a local function to play a call that never ends. */
export const NEVER_ENDS = Symbol('never ends');

/** Thrown by a local function to play a call the sandbox cut off. */
export class Cut {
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

/** An in-process executor over two local functions, whatever the `functionId`. `log` gets one line per call; `tick` runs once per call. */
export function localExecutor(old: Local, next: Local, log: string[] = [], tick: () => void = () => {}): Executor {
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

/** A merged pull request of `o/r` that changed these files (status `modified` unless given). */
export function snapshotOf(...files: [string, FileStatus?][]): PrSnapshot {
  return {
    ref: { owner: 'o', repo: 'r', number: 1 },
    url: 'https://github.com/o/r/pull/1',
    title: 't',
    body: '',
    author: 'a',
    merged: true,
    oldSha: 'a'.repeat(40),
    newSha: 'b'.repeat(40),
    commits: [],
    files: files.map(([path, status = 'modified']) => ({ path, status })),
  };
}

/** One hero: a changed file of a made-up pull request, its function on both sides, and a reader of its two versions. */
export interface Hero {
  name: string;
  /** The changed file. */
  path: string;
  old: Local;
  new: Local;
  read: FileReader;
}

const hero = (name: string, path: string, old: Local, next: Local): Hero => ({
  name,
  path,
  old,
  new: next,
  read: (side, at) =>
    Promise.resolve(at === path ? readFileSync(new URL(`./heroes/${name}.${side}.ts`, import.meta.url), 'utf8') : null),
});

export const HEROES = {
  csv: hero('csv', 'src/csv.ts', csvOld.splitCsvLine, csvNew.splitCsvLine),
  brightness: hero('brightness', 'src/image.ts', brightnessOld.adjustBrightness, brightnessNew.adjustBrightness),
  currency: hero('currency', 'lib/payments.ts', currencyOld.formatCurrency, currencyNew.formatCurrency),
  group: hero('group', 'src/aggregation.ts', groupOld.groupBySize, groupNew.groupBySize),
  date: hero('date', 'src/dates.ts', dateOld.parseDay, dateNew.parseDay),
};
