/** Source files of made-up pull requests, as text. Discovery only parses them; nothing here is ever run. */

const FORMS_OLD = `
import { helper } from './helper';
const RATE = 2;
export function declared(n: number): number { return n * RATE; }
export const arrow = (text: string, times = 2): string => text.repeat(times);
function listed(items: string[]): number { return items.length; }
function viaHelper(n: number): number { return helper(n); }
function untouched(n: number): number { return n + 1; }
export { listed, viaHelper as renamed, untouched };
export default function main(flag?: boolean): boolean { return !flag; }
export const notAFunction = 42;
`;

const FORMS_NEW = `
import { helper } from './helper';
const RATE = 3;
export function declared(n: number): number { return n * RATE; }
export const arrow = (text: string, times = 2): string => text.repeat(times + 1).split(/x+/).join('-');
// A comment and new line breaks are not a change.
function listed(
  items: string[],
): number {
  return items.length;
}
function viaHelper(n: number): number { return helper(n); }
function untouched(n: number): number { return n + 1; }
export { listed, viaHelper as renamed, untouched };
export default function main(flag?: boolean): boolean { return flag !== true; }
export const notAFunction = 43;
`;

const SHAPES = `
import type { Imported } from './types';
interface Named { name: string }
interface Person extends Named { age?: number; tags: string[]; onChange?: () => void }
type Mode = 'fast' | 'slow' | 3;
enum Level { Low, High = 5, Text = 'text' }
export function shapes<T>(
  person: Person, modes: Mode[], pair: [number, string?], scores: Record<string, number>,
  when: Map<string, Date>, bytes: Uint8Array | null, level: Level, generic: T, imported: Imported,
  { deep }: { deep: Set<bigint> }, flag = false,
): number { return VERSION; }
`;

const CANNOT = `
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import type { Stats } from 'node:fs';
let counter = 0;
class Shape { size = 1; }
const format = (n: number): string => String(n + counter);
export function readsFile(path: string): string { return readFileSync(path, 'utf8') + VERSION; }
export function touchesDom(id: string): number { return document.querySelectorAll(id).length + VERSION; }
export function takesCallback(items: number[], each: (n: number) => number): number[] { return items.map(each).concat(VERSION); }
export function counts(): number { counter += VERSION; return counter; }
export function countsThroughHelper(n: number): string { return format(n + VERSION); }
export async function callsNetwork(url: string): Promise<number> { return (await fetch(url)).status + VERSION; }
export function usesThis(this: { n: number }, n: number): number { return this.n + n + VERSION; }
export function* yields(n: number): Generator<number> { yield n + VERSION; }
export function evaluates(code: string): unknown { return eval(code + VERSION); }
export function takesInstance(shape: Shape): number { return shape.size + VERSION; }
export function takesRest(...parts: string[]): number { return parts.length + VERSION; }
export function queries(sql: string): unknown { return new Pool().query(sql + VERSION); }
export function readsEnv(name: string): string { return process.env[name] + String(VERSION); }
export function optionalCallback(n: number, log?: (n: number) => void): number { return n + VERSION; }
export function shadows(document: string[], window: number, stats?: Stats): number { return document.length + window + VERSION; }
`;

/** Each side maps a path to the text of the file at that commit. */
export const SIDES = {
  old: {
    'src/forms.ts': FORMS_OLD,
    'src/helper.ts': 'export function helper(n: number): number { return n; }',
    'src/shapes.ts': SHAPES.replaceAll('VERSION', '1'),
    'src/types.ts': 'export interface Imported { id: number }',
    'src/cannot.ts': CANNOT.replaceAll('VERSION', '1'),
    'lib/plan.ts': 'export function formatMoney(amount: number): string { return amount.toFixed(2); }',
    'src/moved-from.ts': 'export function get(path: string): string { return path.trim(); }\nexport function stays(): number { return 1; }',
    'src/gone.ts': 'export const dropped = (n: number): number => n;',
  },
  new: {
    'src/forms.ts': FORMS_NEW,
    'src/helper.ts': 'export function helper(n: number): number { return n + 0.5; }',
    'src/shapes.ts': SHAPES.replaceAll('VERSION', '2'),
    'src/types.ts': 'export interface Imported { id: number }',
    'src/cannot.ts': CANNOT.replaceAll('VERSION', '2'),
    'tsconfig.json': '{ // comments are allowed here\n "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["./*"] } } }',
    'lib/plan.ts': "export { formatMoney } from '@/lib/format.js';",
    'lib/format.ts': 'export function formatMoney(amount: number, digits = 0): string { return amount.toFixed(digits); }',
    'src/moved-from.ts': 'export function stays(): number { return 1; }',
    'src/moved-to.ts': 'export function get(path: string): string { return path; }',
    'src/extra.ts': 'export const fresh = (n: number): number => n;',
  },
} as const;
