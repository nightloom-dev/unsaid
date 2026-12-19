import type { FileReader, Side } from '../pr.ts';
import { parseModule } from './module.ts';
import type { Decl, Module, TS } from './module.ts';

const SOURCE = ['.ts', '.tsx', '.js', '.jsx', '.mjs'];
// Tried in TypeScript's order from a TypeScript file, JavaScript first from a JavaScript one: each miss is a request.
const TS_FIRST = ['.ts', '.tsx', '.d.ts', '/index.ts', '/index.tsx', '/index.d.ts', '.js', '.jsx', '.mjs', '/index.js', '/index.jsx', '/index.mjs'];
const JS_FIRST = [...TS_FIRST.slice(6), ...TS_FIRST.slice(0, 6)];
/** How many re-exports in a row are followed before giving up. */
const MAX_HOPS = 5;

/** Reads and parses the files of one side, each at most once. */
export interface Loader {
  /** The module at this exact path, or `null` when there is no such source file. */
  load(path: string): Promise<Module | null>;
  /** The module an import specifier in `from` leads to: relative, or through `tsconfig.json` paths. `null` for a package or a miss. */
  resolve(from: string, specifier: string): Promise<Module | null>;
  /** The function behind an exported name, following re-exports, with the module that holds its body. */
  locate(module: Module, exportName: string): Promise<{ module: Module; decl: Decl } | null>;
}

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** `a/b/../c/./d` → `a/c/d`. */
function normalize(path: string): string {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') out.pop();
    else if (part !== '.' && part !== '') out.push(part);
  }
  return out.join('/');
}

/** Imports of data and assets: never a source file, so no file is asked for (each miss is a network request). */
const ASSET = /\.(json|css|scss|sass|less|svg|png|jpe?g|gif|webp|avif|ico|md|mdx|txt|html|graphql|gql|ya?ml|woff2?|ttf|otf)$/i;

/** The files a specifier may mean, in the order they are tried. A `.d.ts` file is read for its types only. */
function candidates(base: string, fromJs: boolean): string[] {
  const dot = base.lastIndexOf('.');
  const ext = dot > base.lastIndexOf('/') ? base.slice(dot) : '';
  const stem = base.slice(0, base.length - ext.length);
  if (ASSET.test(ext)) return [];
  if (ext === '.js' || ext === '.jsx' || ext === '.mjs') return [`${stem}.ts`, `${stem}.tsx`, base];
  if (SOURCE.includes(ext)) return [base];
  return (fromJs ? JS_FIRST : TS_FIRST).map((e) => base + e);
}

export function createLoader(ts: TS, side: Side, read: FileReader): Loader {
  const modules = new Map<string, Promise<Module | null>>();
  let aliases: Promise<(specifier: string) => string[]> | undefined;

  const load = (path: string): Promise<Module | null> => {
    const known = modules.get(path);
    if (known !== undefined) return known;
    const loading = SOURCE.some((ext) => path.endsWith(ext))
      ? read(side, path).then((text) => (text === null ? null : parseModule(ts, path, text)))
      : Promise.resolve(null);
    modules.set(path, loading);
    return loading;
  };

  /** Reads `compilerOptions.baseUrl` and `paths` of the root `tsconfig.json` once. */
  const readAliases = async (): Promise<(specifier: string) => string[]> => {
    const text = await read(side, 'tsconfig.json');
    const config: unknown = text === null ? {} : ts.parseConfigFileTextToJson('tsconfig.json', text).config;
    const options = record(record(config)['compilerOptions']);
    const baseUrl = typeof options['baseUrl'] === 'string' ? options['baseUrl'] : '.';
    const paths = Object.entries(record(options['paths']));
    return (specifier) =>
      paths.flatMap(([pattern, targets]) => {
        const star = pattern.indexOf('*');
        const prefix = star < 0 ? pattern : pattern.slice(0, star);
        if (star < 0 ? specifier !== pattern : !specifier.startsWith(prefix)) return [];
        const rest = star < 0 ? '' : specifier.slice(prefix.length);
        return (Array.isArray(targets) ? targets : [])
          .filter((target): target is string => typeof target === 'string')
          .map((target) => normalize(`${baseUrl}/${target.replace('*', rest)}`));
      });
  };

  const resolve = async (from: string, specifier: string): Promise<Module | null> => {
    const bases = specifier.startsWith('.')
      ? [normalize(`${from.slice(0, from.lastIndexOf('/') + 1)}${specifier}`)]
      : (await (aliases ??= readAliases()))(specifier);
    for (const path of bases.flatMap((base) => candidates(base, /\.(js|jsx|mjs)$/.test(from)))) {
      const module = await load(path);
      if (module !== null) return module;
    }
    return null;
  };

  const locate: Loader['locate'] = async (module, exportName) => {
    let at: Module | null = module;
    let name = exportName;
    for (let hop = 0; at !== null && hop < MAX_HOPS; hop += 1) {
      const ref = at.exports.get(name);
      if (ref === undefined) return null;
      const target: { from: string; name: string } | undefined = 'from' in ref ? ref : at.imports.get(ref.local);
      const decl = 'local' in ref ? at.decls.get(ref.local) : undefined;
      if (decl !== undefined) return decl.fn === null ? null : { module: at, decl };
      if (target === undefined) return null;
      [at, name] = [await resolve(at.path, target.from), target.name];
    }
    return null;
  };

  return { load, resolve, locate };
}
