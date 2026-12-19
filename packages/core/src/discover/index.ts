import type { CannotRun, Discover, FunctionPair, FunctionSite } from '../functions.ts';
import type { PrFile, Side } from '../pr.ts';
import { reach } from './module.ts';
import type { Decl, Fn, Module, TS } from './module.ts';
import { createLoader } from './resolve.ts';
import type { Loader } from './resolve.ts';
import { paramsOf } from './shape.ts';
import type { Scope } from './shape.ts';
import { literalsOf, staticReason } from './signs.ts';

const SOURCE = /\.(ts|tsx|js|jsx|mjs)$/;

/** An exported function on one side: where it is exported and where its body is. */
interface Found {
  site: FunctionSite;
  module: Module;
  decl: Decl;
  fn: Fn;
}

/** The exported functions of one changed file on one side, by export name. */
async function exportedFunctions(loader: Loader, path: string | null): Promise<Map<string, Found>> {
  const found = new Map<string, Found>();
  const module = path === null ? null : await loader.load(path);
  if (module === null) return found;
  const names = [...module.exports.keys()];
  const located = await Promise.all(names.map((exportName) => loader.locate(module, exportName)));
  names.forEach((exportName, i) => {
    const at = located[i];
    if (at?.decl.fn) found.set(exportName, { site: { path: module.path, exportName }, ...at, fn: at.decl.fn });
  });
  return found;
}

/** The type declarations visible from a module: its own, and those of the relative modules it imports. */
async function scopeOf(ts: TS, loader: Loader, module: Module): Promise<Scope> {
  const types = new Map(module.types);
  const imports = [...module.imports];
  const sources = await Promise.all(imports.map(([, imported]) => loader.resolve(module.path, imported.from)));
  for (const [i, [local, imported]] of imports.entries()) {
    const source = sources[i] ?? null;
    const node = source?.types.get(imported.name);
    if (node !== undefined && !types.has(local)) types.set(local, node);
    for (const [name, other] of source?.types ?? []) if (!types.has(name)) types.set(name, other);
  }
  return { ts, types };
}

/** What the function uses besides its own text: the text of every declaration it reaches in its file, and of what it imports from a changed file. */
async function surroundings(loader: Loader, found: Found, changed: Set<string>): Promise<string> {
  const reached = reach(found.module, found.decl);
  const parts = reached.slice(1).map((decl) => `${decl.name}=${decl.text}`);
  const names = [...new Set(reached.flatMap((decl) => [...decl.refs]))];
  const imported = await Promise.all(
    names.map(async (name) => {
      const ref = found.module.imports.get(name);
      if (ref === undefined || ref.typeOnly) return [];
      const source = await loader.resolve(found.module.path, ref.from);
      if (source === null || !changed.has(source.path)) return [];
      const body = await loader.locate(source, ref.name);
      return [`${name}<-${body ? reach(body.module, body.decl).map((decl) => decl.text).join(' ') : source.file.text}`];
    }),
  );
  return [...parts, ...imported.flat()].sort().join('\n');
}

export const discover: Discover = async (snapshot, read, onProgress) => {
  const ts: TS = (await import('typescript')).default;
  const loaders: Record<Side, Loader> = { old: createLoader(ts, 'old', read), new: createLoader(ts, 'new', read) };
  const files = snapshot.files.filter((file) => SOURCE.test(file.path) && !file.path.endsWith('.d.ts') && file.status !== 'unchanged');
  const changed = new Set(files.flatMap((file: PrFile) => [file.path, file.previousPath ?? file.path]));
  const pairs: FunctionPair[] = [];
  const alone: Record<Side, Found[]> = { old: [], new: [] };

  const pair = async (old: Found | null, next: Found | null): Promise<void> => {
    const main = next ?? old;
    if (main === null) return;
    let tier: 1 | 2 = 1;
    if (old && next && old.decl.text === next.decl.text) {
      if ((await surroundings(loaders.old, old, changed)) === (await surroundings(loaders.new, next, changed))) return;
      tier = 2;
    }
    const scopes = { old: old && (await scopeOf(ts, loaders.old, old.module)), new: next && (await scopeOf(ts, loaders.new, next.module)) };
    const params =
      old && scopes.old
        ? paramsOf(scopes.old, old.fn, old.module.file, next && scopes.new ? { fn: next.fn, scope: scopes.new } : undefined)
        : next && scopes.new
          ? paramsOf(scopes.new, next.fn, next.module.file)
          : [];
    const blocking = params.find((param) => param.shape.kind === 'unsupported');
    const cannotRun: CannotRun | null = !old
      ? { code: 'added', detail: 'the function exists only in the new version' }
      : !next
        ? { code: 'removed', detail: 'the function exists only in the old version' }
        : blocking?.shape.kind === 'unsupported'
          ? { code: 'unsupported-param', detail: `${blocking.name}: ${blocking.shape.reason}` }
          : (staticReason(ts, old.module, old.decl) ?? staticReason(ts, next.module, next.decl));
    const sides = [old, next].filter((side) => side !== null);
    const isAsync = (found: Found): boolean =>
      (ts.getModifiers(found.fn) ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword) ||
      /^Promise\b/.test(found.fn.type?.getText(found.module.file) ?? '');
    pairs.push({
      id: `${main.site.path}#${main.site.exportName}`,
      name: main.site.exportName === 'default' ? main.decl.name : main.site.exportName,
      old: old?.site ?? null,
      new: next?.site ?? null,
      tier,
      async: sides.some(isAsync),
      params,
      oldText: old?.decl.source ?? '',
      newText: next?.decl.source ?? '',
      literals: literalsOf(ts, sides.flatMap((side) => reach(side.module, side.decl).map((decl) => decl.node))),
      ...(cannotRun ? { cannotRun } : {}),
    });
  };

  // Files, and the functions of a file, are read at the same time: each file read is a network request in the browser.
  // The loaders keep one promise per path, and the pairs are sorted at the end, so the answer does not depend on timing.
  let done = 0;
  const single = await Promise.all(
    files.map(async (file) => {
      const [old, next] = await Promise.all([
        exportedFunctions(loaders.old, file.status === 'added' ? null : (file.previousPath ?? file.path)),
        exportedFunctions(loaders.new, file.status === 'removed' ? null : file.path),
      ]);
      await Promise.all([...old].map(([name, before]) => next.has(name) && pair(before, next.get(name) ?? null)));
      onProgress?.((done += 1), files.length);
      const only = (side: Map<string, Found>, other: Map<string, Found>) => [...side].filter(([name]) => !other.has(name)).map(([, found]) => found);
      return { old: only(old, next), new: only(next, old) };
    }),
  );
  alone.old.push(...single.flatMap((s) => s.old));
  alone.new.push(...single.flatMap((s) => s.new));
  // A function that left one changed file and appeared in another under the same name is one function that moved.
  const rest: [Found | null, Found | null][] = [];
  for (const before of alone.old) {
    const moved = alone.new.filter((after) => after.site.exportName === before.site.exportName);
    const unique = moved.length === 1 && alone.old.filter((other) => other.site.exportName === before.site.exportName).length === 1;
    const after = unique ? (moved[0] ?? null) : null;
    if (after) alone.new.splice(alone.new.indexOf(after), 1);
    rest.push([before, after]);
  }
  await Promise.all([...rest, ...alone.new.map((after): [null, Found] => [null, after])].map(([before, after]) => pair(before, after)));
  return pairs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
};
