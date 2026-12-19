/** Pure helpers of the bundler: repo paths, `tsconfig.json` paths, npm specifiers and exact versions. No esbuild, no network. */

const SOURCE = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
const JS = ['.js', '.jsx', '.mjs', '.cjs'];

/** `a/b/../c/./d` → `a/c/d`. Paths are relative to the repo root, without a leading `/`. */
export function normalize(path: string): string {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') out.pop();
    else if (part !== '.' && part !== '') out.push(part);
  }
  return out.join('/');
}

/** The folder of a repo path, with a trailing `/`, or `''` at the root. */
export const dirOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);

const extOf = (path: string): string => {
  const dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') ? path.slice(dot) : '';
};

/** The files an import may mean, in the order they are tried. `./x.js` from TypeScript means `./x.ts`; a `.d.ts` comes last. */
export function candidates(base: string): string[] {
  const ext = extOf(base);
  const stem = base.slice(0, base.length - ext.length);
  if (JS.includes(ext)) return [`${stem}.ts`, `${stem}.tsx`, base];
  if (SOURCE.includes(ext) || ext === '.json') return [base];
  const bare = [...SOURCE.map((e) => base + e), `${base}.json`, ...SOURCE.map((e) => `${base}/index${e}`), `${base}.d.ts`, `${base}/index.d.ts`];
  return ext === '' ? bare : [base, ...bare];
}

/** The esbuild loader for a repo file. A declaration file or anything that is not code or JSON is an empty module. */
export function loaderOf(path: string): 'ts' | 'tsx' | 'jsx' | 'js' | 'json' | 'empty' {
  if (path.endsWith('.d.ts')) return 'empty';
  const ext = extOf(path);
  if (ext === '.ts' || ext === '.mts' || ext === '.cts') return 'ts';
  if (ext === '.tsx') return 'tsx';
  if (ext === '.js' || ext === '.jsx') return 'jsx';
  if (ext === '.mjs' || ext === '.cjs') return 'js';
  return ext === '.json' ? 'json' : 'empty';
}

/** JSON with comments and trailing commas, as `tsconfig.json` is often written. */
export function parseJsonc(text: string): unknown {
  const keepStrings = (pattern: RegExp) => (s: string) => s.replace(pattern, (m) => (m.startsWith('"') ? m : ''));
  const noComments = keepStrings(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g)(text);
  return JSON.parse(keepStrings(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g)(noComments));
}

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** What the bundler uses of the root `tsconfig.json`: path aliases, `baseUrl`, and the options esbuild reads. */
export interface Tsconfig {
  /** The repo paths an aliased specifier maps to, in order; empty when no pattern matches. */
  aliases(specifier: string): string[];
  /** Set only when the config names one: then a bare specifier may also be a file under it. */
  baseUrl: string | null;
  /** The JSX and class options, for esbuild's `tsconfigRaw`. */
  compilerOptions: Record<string, unknown>;
}

export function readTsconfig(text: string | null): Tsconfig {
  let options: Record<string, unknown> = {};
  try {
    options = text === null ? {} : record(record(parseJsonc(text))['compilerOptions']);
  } catch {
    // An unreadable config is the same as none: imports that need it fail as unresolved.
  }
  const baseUrl = typeof options['baseUrl'] === 'string' ? normalize(options['baseUrl']) : null;
  const paths = Object.entries(record(options['paths']));
  const keep = ['jsx', 'jsxFactory', 'jsxFragmentFactory', 'jsxImportSource', 'experimentalDecorators', 'useDefineForClassFields'];
  return {
    baseUrl,
    compilerOptions: Object.fromEntries(keep.filter((key) => key in options).map((key) => [key, options[key]])),
    aliases: (specifier) =>
      paths.flatMap(([pattern, targets]) => {
        const star = pattern.indexOf('*');
        const prefix = star < 0 ? pattern : pattern.slice(0, star);
        const suffix = star < 0 ? '' : pattern.slice(star + 1);
        if (star < 0 ? specifier !== pattern : !(specifier.startsWith(prefix) && specifier.endsWith(suffix))) return [];
        const rest = star < 0 ? '' : specifier.slice(prefix.length, specifier.length - suffix.length);
        return (Array.isArray(targets) ? targets : [])
          .filter((target): target is string => typeof target === 'string')
          .map((target) => normalize(`${baseUrl ?? '.'}/${target.replace('*', rest)}`));
      }),
  };
}

const NODE = new Set(
  'assert async_hooks buffer child_process cluster console constants crypto dgram diagnostics_channel dns domain events fs http http2 https inspector module net os path perf_hooks process punycode querystring readline repl stream string_decoder sys timers tls trace_events tty url util v8 vm wasi worker_threads zlib'.split(' '),
);

/** The Node built-in a specifier names (`node:fs`, `fs/promises` → `fs`), or `null`. */
export function nodeBuiltin(specifier: string): string | null {
  if (specifier.startsWith('node:')) return specifier.slice(5).split('/')[0] ?? null;
  const name = specifier.split('/')[0] ?? '';
  return NODE.has(name) ? name : null;
}

const NPM_NAME = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;

/** `@scope/name/sub/path` → `{ name: '@scope/name', subpath: 'sub/path' }`; `null` when it is not an npm package name. */
export function splitPackage(specifier: string): { name: string; subpath: string } | null {
  const parts = specifier.split('/');
  const size = specifier.startsWith('@') ? 2 : 1;
  const name = parts.slice(0, size).join('/');
  const subpath = parts.slice(size).join('/');
  if (!NPM_NAME.test(name) || !SUBPATH.test(subpath) || subpath.split('/').some((s) => s === '.' || s === '..')) return null;
  return { name, subpath };
}

const SUBPATH = /^(?:[\w.~@+-]+(?:\/[\w.~@+-]+)*)?$/;

/** An exact version: what the bundler may put in a CDN URL. */
export const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/**
 * The lowest version a `package.json` range allows, as an exact version, or `null` when there is no single lowest one
 * we can name (`*`, `latest`, `>1.2.3`, `<2`, a tag, a git or file source). Never a range (INV-9).
 * `^4.17.21` → `4.17.21`, `~1.2` → `1.2.0`, `>=2 <3` → `2.0.0`, `1.x || 2.x` → `1.0.0`, `1.0.0 - 2.0.0` → `1.0.0`.
 */
export function exactVersion(range: string): string | null {
  const first = (range.split('||')[0] ?? '').trim();
  const lower = (first.split(/\s+-\s+/)[0] ?? '').trim().split(/\s+/)[0] ?? '';
  const match = /^(?:\^|~>?|>=|=)?v?(\d+)(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.exec(lower);
  if (!match) return null;
  const [, major = '0', minor, patch, pre = ''] = match;
  const digits = (part: string | undefined) => (part === undefined || /[xX*]/.test(part) ? '0' : String(Number(part)));
  const version = `${Number(major)}.${digits(minor)}.${digits(patch)}${pre}`;
  return EXACT.test(version) ? version : null;
}

const NPM_FILE = /^https:\/\/cdn\.jsdelivr\.net\/npm\/((?:@[^/@]+\/)?[^/@]+)@([^/]+)((?:\/[^/]+)*)\/\+esm$/;

/** The package and exact version of a jsDelivr `+esm` URL, or `null` for any other URL: the only shape the bundler fetches. */
export function npmFile(url: string): { pkg: string; version: string } | null {
  const [, pkg = '', version = '', rest = ''] = NPM_FILE.exec(url) ?? [];
  const subpath = rest.slice(1);
  const ok = NPM_NAME.test(pkg) && EXACT.test(version) && SUBPATH.test(subpath) && !subpath.split('/').some((s) => s === '.' || s === '..');
  return ok ? { pkg, version } : null;
}

/** The jsDelivr URL of one npm import: one self-contained ES module for an exact version. */
export function npmUrl(name: string, version: string, subpath: string): string {
  const url = `https://cdn.jsdelivr.net/npm/${name}@${version}${subpath ? `/${subpath}` : ''}/+esm`;
  if (!npmFile(url)) throw new Error(`not an exact npm module: ${name}@${version}/${subpath}`);
  return url;
}

/** The dependency entry for `name` in a parsed `package.json`, following an `npm:` alias. */
export function dependency(manifest: unknown, name: string): { name: string; range: string } | null {
  const m = record(manifest);
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    const range = record(m[field])[name];
    if (typeof range !== 'string') continue;
    const alias = /^npm:((?:@[^/@]+\/)?[^@]+)@(.+)$/.exec(range);
    return alias ? { name: alias[1] ?? name, range: alias[2] ?? '' } : { name, range };
  }
  return null;
}
