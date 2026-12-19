/**
 * The bundler: one side of one changed file → one classic script for a sandbox Worker. esbuild-wasm runs in the browser
 * over a virtual file system: repo files through the `FileReader`, `tsconfig.json` paths, npm packages as single ES
 * modules from jsDelivr at an exact version (fetched here, on the host: the sandbox has no network), and our Worker
 * runtime (`web/sandbox/runtime.ts` with the codec) first. The script registers the requested exports with the runtime.
 * PR code stays text here; only the sandbox evaluates it (INV-1).
 */
import type { CannotRun, FileReader, PrSnapshot, Side } from '@unsaid/core';
import * as esbuild from 'esbuild-wasm/esm/browser.js';
import wasmURL from 'esbuild-wasm/esbuild.wasm?url';
import { candidates, dependency, dirOf, exactVersion, loaderOf, nodeBuiltin, normalize, npmFile, npmUrl, readTsconfig, splitPackage } from './resolve.ts';

/** One side of one file, built. */
export interface Built {
  side: Side;
  path: string;
  /** The whole Worker script: the runtime, then the module, then the registration of `exports`. */
  code: string;
  exports: string[];
  /** Every npm package in the script, at the exact version that was loaded. */
  resolved: { pkg: string; version: string }[];
  bytes: number;
}

export interface BuildOptions {
  /** Cut plan row 2: with `false`, an import of an npm package makes the build `cannot run: import-unresolved`. */
  npmImports?: boolean;
  /** Loads one npm module by URL; tests inject a recorded copy. */
  fetchText?: (url: string) => Promise<string>;
}

/** Limits of one side (spec §10). */
export const LIMITS = { files: 60, bytes: 2_000_000 };

// The runtime and the codec, as text, for the `unsaid` namespace. Read as text, never imported here.
const strip = (files: Record<string, string>, from: string, to: string) =>
  Object.fromEntries(Object.entries(files).map(([path, text]) => [to + path.slice(from.length), text]));
const RUNTIME: Record<string, string> = {
  ...strip(import.meta.glob<string>('../../sandbox/*.ts', { query: '?raw', import: 'default', eager: true }), '../../sandbox/', 'sandbox/'),
  ...strip(
    import.meta.glob<string>(['../../../packages/codec/src/*.ts', '!**/*.test.ts'], { query: '?raw', import: 'default', eager: true }),
    '../../../packages/codec/src/',
    'codec/',
  ),
};

let ready: Promise<void> | undefined;
/** Starts esbuild once per page; a failed start is forgotten, so the next build tries again. */
const startEsbuild = (): Promise<void> => {
  ready ??= esbuild.initialize({ wasmURL }).catch((error: unknown) => {
    ready = undefined;
    throw error;
  });
  return ready;
};
const npmCache = new Map<string, Promise<string>>();
const fetchNpm = async (url: string): Promise<string> => {
  const response = await fetch(url, { method: 'GET' });
  if (!response.ok) throw new Error(`${response.status}`);
  return response.text();
};

class Cut extends Error {
  reason: CannotRun;
  constructor(reason: CannotRun) {
    super(`${reason.code}: ${reason.detail}`);
    this.reason = reason;
  }
}

/** Builds the requested exports of `path` at one side. Every failure is a "cannot run" with its first line, never a throw. */
export async function build(
  side: Side,
  _snapshot: PrSnapshot,
  path: string,
  exportNames: string[],
  read: FileReader,
  options: BuildOptions = {},
): Promise<Built | { cannotRun: CannotRun }> {
  try {
    await startEsbuild();
  } catch (error) {
    return { cannotRun: { code: 'build-failed', detail: `the bundler could not start: ${error instanceof Error ? error.message : String(error)}` } };
  }
  const fetchText = options.fetchText ?? fetchNpm;
  const resolved = new Map<string, string>();
  const manifests = new Map<string, Promise<unknown>>();
  const tsconfig = readTsconfig(await read(side, 'tsconfig.json').catch(() => null));
  const used = { files: 0, bytes: 0 };
  let cut: CannotRun | undefined;

  const exists = async (paths: string[]) => {
    for (const candidate of paths) if ((await read(side, candidate)) !== null) return candidate;
    return null;
  };
  const manifest = (dir: string) => {
    let known = manifests.get(dir);
    if (!known) {
      known = read(side, `${dir}package.json`).then((text) => (text === null ? null : JSON.parse(text)), () => null);
      manifests.set(dir, known);
    }
    return known;
  };
  /** The nearest `package.json` above `from` that lists the package. */
  const declared = async (from: string, name: string) => {
    for (let dir = dirOf(from); ; dir = dirOf(dir.slice(0, -1))) {
      const found = dependency(await manifest(dir), name);
      if (found || dir === '') return found;
    }
  };
  const count = (text: string) => {
    used.files += 1;
    used.bytes += text.length;
    if (used.files > LIMITS.files || used.bytes > LIMITS.bytes) throw new Cut({ code: 'too-large', detail: `over ${LIMITS.files} files or ${LIMITS.bytes / 1e6} MB` });
    return text;
  };

  const resolveRepo = async (specifier: string, importer: string, kind: esbuild.ImportKind): Promise<esbuild.OnResolveResult> => {
    const repo = (found: string | null) => (found === null ? null : { path: found, namespace: 'repo' });
    if (/^\.\.?(\/|$)/.test(specifier)) {
      const found = repo(await exists(candidates(normalize(dirOf(importer) + specifier))));
      if (found) return found;
      throw new Cut({ code: 'import-unresolved', detail: specifier });
    }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(specifier) && kind === 'dynamic-import') return { path: specifier, external: true };
    for (const target of tsconfig.aliases(specifier)) {
      const found = repo(await exists(candidates(target)));
      if (found) return found;
    }
    const pkg = splitPackage(specifier);
    const dep = pkg && (await declared(importer, pkg.name));
    // ponytail: a Node built-in fails the whole build; a throw-on-use stub would let sibling functions run.
    const builtin = nodeBuiltin(specifier);
    if (builtin && !dep) throw new Cut({ code: 'node-builtin', detail: builtin });
    if (!dep && tsconfig.baseUrl !== null) {
      const found = repo(await exists(candidates(normalize(`${tsconfig.baseUrl}/${specifier}`))));
      if (found) return found;
    }
    if (!pkg) throw new Cut({ code: 'import-unresolved', detail: specifier });
    if (options.npmImports === false) throw new Cut({ code: 'import-unresolved', detail: `imports ${pkg.name}` });
    if (!dep) throw new Cut({ code: 'import-unresolved', detail: `${pkg.name} is not in package.json` });
    const version = exactVersion(dep.range);
    if (version === null) throw new Cut({ code: 'import-unresolved', detail: `${pkg.name}@${dep.range} has no exact version` });
    return { path: npmUrl(dep.name, version, pkg.subpath), namespace: 'npm' };
  };

  const entry = [
    `import { register } from "unsaid:sandbox/runtime.ts";`,
    `import { ${exportNames.map((name, i) => `${JSON.stringify(name)} as e${i}`).join(', ')} } from ${JSON.stringify(`repo:${path}`)};`,
    `register({ ${exportNames.map((name, i) => `${JSON.stringify(name)}: e${i}`).join(', ')} });`,
  ].join('\n');

  const plugin: esbuild.Plugin = {
    name: 'unsaid',
    setup(b) {
      // A failure becomes an esbuild error; the first Cut is kept as the reason.
      const guard = async <T>(work: () => Promise<T>): Promise<T | { errors: { text: string }[] }> => {
        try {
          return await work();
        } catch (error) {
          if (error instanceof Cut) cut ??= error.reason;
          return { errors: [{ text: error instanceof Error ? error.message : String(error) }] };
        }
      };
      b.onResolve({ filter: /.*/ }, (args) =>
        guard(async (): Promise<esbuild.OnResolveResult> => {
          const { path: spec, namespace, importer, kind } = args;
          if (kind === 'entry-point') return { path: 'entry', namespace: 'entry' };
          if (namespace === 'entry' && spec.startsWith('unsaid:')) return { path: spec.slice(7), namespace: 'unsaid' };
          if (namespace === 'entry' && spec.startsWith('repo:')) return { path: spec.slice(5), namespace: 'repo' };
          if (namespace === 'unsaid') return { path: spec === '@unsaid/codec' ? 'codec/index.ts' : normalize(dirOf(importer) + spec), namespace: 'unsaid' };
          // Inside an npm module only another exact jsDelivr module may be imported.
          if (namespace === 'npm' && /^(\.{0,2}\/|https:\/\/)/.test(spec)) {
            const url = new URL(spec, importer).href;
            if (npmFile(url)) return { path: url, namespace: 'npm' };
          }
          if (namespace === 'repo') return resolveRepo(spec, importer, kind);
          throw new Cut({ code: 'import-unresolved', detail: spec });
        }),
      );
      b.onLoad({ filter: /.*/, namespace: 'entry' }, () => ({ contents: entry, loader: 'js' }));
      b.onLoad({ filter: /.*/, namespace: 'unsaid' }, (args) => ({ contents: RUNTIME[args.path] ?? '', loader: 'ts' }));
      b.onLoad({ filter: /.*/, namespace: 'repo' }, (args) =>
        guard(async () => {
          const text = await read(side, args.path);
          if (text === null) throw new Cut({ code: 'build-failed', detail: `${args.path} does not exist at the ${side} commit` });
          return { contents: count(text), loader: loaderOf(args.path) };
        }),
      );
      b.onLoad({ filter: /.*/, namespace: 'npm' }, (args) =>
        guard(async () => {
          const at = npmFile(args.path);
          if (!at) throw new Cut({ code: 'import-unresolved', detail: args.path });
          resolved.set(at.pkg, at.version);
          let text = npmCache.get(args.path);
          if (!text) {
            text = fetchText(args.path);
            npmCache.set(args.path, text);
            text.catch(() => npmCache.delete(args.path));
          }
          const contents = await text.catch(() => {
            throw new Cut({ code: 'import-unresolved', detail: `could not load ${args.path}` });
          });
          return { contents: count(contents), loader: 'js' as const };
        }),
      );
    },
  };

  try {
    const out = await esbuild.build({
      entryPoints: ['entry'],
      bundle: true,
      write: false,
      format: 'iife',
      platform: 'browser',
      target: 'esnext',
      charset: 'utf8',
      legalComments: 'none',
      logLevel: 'silent',
      banner: { js: '"use strict";' },
      define: { 'process.env.NODE_ENV': '"production"' },
      tsconfigRaw: { compilerOptions: tsconfig.compilerOptions },
      plugins: [plugin],
    });
    const file = out.outputFiles?.[0];
    if (!file) return { cannotRun: { code: 'build-failed', detail: 'esbuild wrote no output' } };
    if (file.contents.byteLength > LIMITS.bytes) return { cannotRun: { code: 'too-large', detail: `${file.contents.byteLength} bytes` } };
    return {
      side,
      path,
      code: file.text,
      exports: exportNames,
      resolved: [...resolved].map(([pkg, version]) => ({ pkg, version })).sort((a, b) => a.pkg.localeCompare(b.pkg)),
      bytes: file.contents.byteLength,
    };
  } catch (error) {
    if (cut) return { cannotRun: cut };
    const first = (error as esbuild.BuildFailure).errors?.[0];
    const where = first?.location ? `${first.location.file.replace(/^\w+:/, '')}:${first.location.line}: ` : '';
    return { cannotRun: { code: 'build-failed', detail: first ? `${where}${first.text}` : String(error) } };
  }
}
