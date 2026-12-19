import type { Node } from 'typescript';
import type { CannotRun, Literals } from '../functions.ts';
import { eachValueName, reach } from './module.ts';
import type { Decl, Module, TS } from './module.ts';

const NETWORK = new Set(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'navigator', 'importScripts']);
const DOM = new Set(['document', 'window', 'localStorage', 'sessionStorage', 'location', 'history', 'alert']);
const NODE_GLOBALS = new Set(['process', 'require', 'Buffer', '__dirname', '__filename']);
const FILE_SYSTEM = /^(node:)?fs(\/promises)?$|^fs-extra$/;
const NODE_BUILTIN = /^node:|^(path|os|child_process|crypto|http|https|net|stream|url|util|zlib|worker_threads|readline|events)$/;
const DATABASE = /^(pg|mysql2?|mongodb|mongoose|sqlite3?|better-sqlite3|redis|ioredis|knex|typeorm|sequelize|drizzle-orm|@prisma\/client)(\/|$)/;
/** Most literals of one kind kept for a function. */
const MAX_LITERALS = 64;

const reason = (code: CannotRun['code'], detail: string): CannotRun => ({ code, detail });

/** Names bound inside the nodes (parameters, variables, functions), which hide a global of the same name. */
function boundNames(ts: TS, nodes: Node[]): Set<string> {
  const bound = new Set<string>();
  const visit = (node: Node): void => {
    const named = ts.isParameter(node) || ts.isVariableDeclaration(node) || ts.isBindingElement(node) || ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node);
    if (named && node.name && ts.isIdentifier(node.name)) bound.add(node.name.text);
    ts.forEachChild(node, visit);
  };
  nodes.forEach(visit);
  return bound;
}

/** True when the function uses the `this` of its caller. */
function usesThis(ts: TS, root: Node): boolean {
  let found = false;
  const visit = (node: Node): void => {
    if (node.kind === ts.SyntaxKind.ThisKeyword) found = true;
    const ownThis = node !== root && (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isClassLike(node) || ts.isMethodDeclaration(node));
    if (!found && !ownThis) ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

/** A sign in the source that the function cannot be run as a pure function, or `null`. Looks at the function and at what it uses in its file. */
export function staticReason(ts: TS, module: Module, decl: Decl): CannotRun | null {
  if (decl.fn?.asteriskToken) return reason('hidden-state', 'generator function: the result is an iterator');
  const reached = reach(module, decl);
  if (reached.some((used) => used.fn !== null && !ts.isArrowFunction(used.fn) && usesThis(ts, used.fn))) return reason('hidden-state', 'uses this');
  const bound = boundNames(ts, reached.map((used) => used.node));
  let found: CannotRun | null = null;
  const check = (name: string, at: Node): void => {
    if (found !== null) return;
    const local = module.decls.get(name);
    const imported = module.imports.get(name);
    if (local?.mutable) found = reason('hidden-state', `module state: ${name}`);
    else if (imported && !imported.typeOnly) {
      if (FILE_SYSTEM.test(imported.from)) found = reason('file-system', imported.from);
      else if (NODE_BUILTIN.test(imported.from)) found = reason('node-builtin', imported.from);
      else if (DATABASE.test(imported.from)) found = reason('database', imported.from);
    } else if (!local && !imported && !bound.has(name)) {
      const called = (ts.isCallExpression(at.parent) || ts.isNewExpression(at.parent)) && at.parent.expression === at;
      if (NETWORK.has(name)) found = reason('network', name);
      else if (DOM.has(name)) found = reason('dom', name);
      else if (NODE_GLOBALS.has(name)) found = reason('node-builtin', name);
      else if ((name === 'eval' || name === 'Function') && called) found = reason('eval', name);
    }
  };
  for (const used of reached) eachValueName(ts, used.node, check);
  return found;
}

/** Number and string literals of the nodes: strings, template text and regular expression sources; a number under a minus sign is negative. */
export function literalsOf(ts: TS, nodes: Node[]): Literals {
  const numbers = new Set<number>();
  const strings = new Set<string>();
  const visit = (node: Node): void => {
    if (ts.isTypeNode(node)) return;
    if (ts.isNumericLiteral(node)) {
      const negative = ts.isPrefixUnaryExpression(node.parent) && node.parent.operator === ts.SyntaxKind.MinusToken;
      const value = Number(node.text) * (negative ? -1 : 1);
      if (Number.isFinite(value)) numbers.add(value);
    } else if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
      if (node.text !== '') strings.add(node.text);
    } else if (ts.isRegularExpressionLiteral(node)) {
      strings.add(node.text.slice(1, node.text.lastIndexOf('/')));
    }
    ts.forEachChild(node, visit);
  };
  nodes.forEach(visit);
  return {
    numbers: [...numbers].sort((a, b) => a - b).slice(0, MAX_LITERALS),
    strings: [...strings].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).slice(0, MAX_LITERALS),
  };
}
