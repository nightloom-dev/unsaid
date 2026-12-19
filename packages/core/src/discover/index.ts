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
  for (const exportName of module?.exports.keys() ?? []) {
    const located = module ? await loader.locate(module, exportName) : null;
    if (module && located?.decl.fn) found.set(exportName, { site: { path: module.path, exportName }, ...located, fn: located.decl.fn });
  }
  return found;
}

/** The type declarations visible from a module: its own, and those of the relative modules it imports. */
async function scopeOf(ts: TS, loader: Loader, module: Module): Promise<Scope> {
  const types = new Map(module.types);
  for (const [local, imported] of module.imports) {
    const source = await loader.resolve(module.path, imported.from);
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
  for (const name of new Set(reached.flatMap((decl) => [...decl.refs]))) {
    const imported = found.module.imports.get(name);
    if (imported === undefined || imported.typeOnly) continue;
    const source = await loader.resolve(found.module.path, imported.from);
    if (source === null || !changed.has(source.path)) continue;
    const body = await loader.locate(source, imported.name);
    parts.push(`${name}<-${body ? reach(body.module, body.decl).map((decl) => decl.text).join(' ') : source.file.text}`);
  }
  return parts.sort().join('\n');
}

export const discover: Discover = async (snapshot, read) => {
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

  for (const file of files) {
    const old = await exportedFunctions(loaders.old, file.status === 'added' ? null : (file.previousPath ?? file.path));
    const next = await exportedFunctions(loaders.new, file.status === 'removed' ? null : file.path);
    for (const name of new Set([...old.keys(), ...next.keys()])) {
      const [before, after] = [old.get(name) ?? null, next.get(name) ?? null];
      if (before && after) await pair(before, after);
      else if (before) alone.old.push(before);
      else if (after) alone.new.push(after);
    }
  }
  // A function that left one changed file and appeared in another under the same name is one function that moved.
  for (const before of alone.old) {
    const moved = alone.new.filter((after) => after.site.exportName === before.site.exportName);
    const unique = moved.length === 1 && alone.old.filter((other) => other.site.exportName === before.site.exportName).length === 1;
    const after = unique ? (moved[0] ?? null) : null;
    if (after) alone.new.splice(alone.new.indexOf(after), 1);
    await pair(before, after);
  }
  for (const after of alone.new) await pair(null, after);
  return pairs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
};
