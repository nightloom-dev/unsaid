// The mechanical check of a screen program (INV-4): only our views and tools, only known ids, no number written by
// the model, short plain text, every group shown, views fed by queries. A program that fails is never rendered.
import { createParser, parseExpression, split, tokenize, walkAST } from '@openuidev/lang-core';
import type { ASTNode } from '@openuidev/lang-core';
import { MUTATION_TOOLS } from './tools.ts';
import { controls, groupViews, library, ROOT, views } from './views.ts';

/** The ids a program for one function may use. */
export interface Known {
  functionId: string;
  groupIds: string[];
  /** Parameter names, in order. */
  params: string[];
}

export type LintResult = { ok: true } | { ok: false; errors: string[] };

/** Longest text the model may write. */
export const MAX_TEXT = 80;

const parser = createParser(library.toJSONSchema(), ROOT);
const CALLS = new Set(['Query', 'Mutation', 'Action', 'Run']);
const DIGIT = /\p{Nd}/u;

type Comp = Extract<ASTNode, { k: 'Comp' }>;
type Statements = Map<string, ASTNode>;
/** The $variable each control writes, by parameter, and the $variables the probe query reads, in order. */
type Bindings = { controls: Map<string, string>; probe: string[] };

const str = (node: ASTNode | undefined): string | null => (node?.k === 'Str' ? node.v : null);

function entry(node: ASTNode | undefined, key: string): ASTNode | undefined {
  return node?.k === 'Obj' ? node.entries.find(([name]) => name === key)?.[1] : undefined;
}

/** The tool a statement queries, when the statement is `Query("<tool>", …)`. */
function queriedTool(statements: Statements, node: ASTNode | undefined): string | null {
  const target = node?.k === 'Ref' ? statements.get(node.n) : undefined;
  return target?.k === 'Comp' && target.name === 'Query' ? str(target.args[0]) : null;
}

/** The statement a reference names; any other node as it is. */
const resolve = (statements: Statements, node: ASTNode | undefined) => (node?.k === 'Ref' ? statements.get(node.n) : node);

/** The group id of `Query("group", {id})`, through a reference. */
function groupIdOf(statements: Statements, node: ASTNode | undefined): string | null {
  const query = resolve(statements, node);
  return query?.k === 'Comp' && query.name === 'Query' && str(query.args[0]) === 'group' ? str(entry(query.args[1], 'id')) : null;
}

/**
 * A card's `intend` and `flag` act on the card's own group: every step is `@Run` of that group's query or of
 * `Mutation(tool, {group: <its id>})`, and one step is that mutation. Otherwise a program could wire one card's
 * "This is intended" to another group, or swap intend and flag.
 */
function checkCardAction(statements: Statements, card: Comp, slot: number, tool: string, shape: string[]) {
  const action = resolve(statements, card.args[slot]);
  if (!action || action.k === 'Null') return;
  const own = groupIdOf(statements, card.args[0]);
  const steps = action.k === 'Comp' && action.name === 'Action' && action.args[0]?.k === 'Arr' ? action.args[0].els : [action];
  const targets = steps.map((step) => (step.k === 'Comp' && step.name === 'Run' ? resolve(statements, step.args[0]) : undefined));
  const acts = (t: ASTNode | undefined) =>
    t?.k === 'Comp' && t.name === 'Mutation' && str(t.args[0]) === tool && str(entry(t.args[1], 'group')) === own;
  const refreshes = (t: ASTNode | undefined) => t !== undefined && own !== null && groupIdOf(statements, t) === own;
  if (own === null || !targets.some(acts) || !targets.every((t) => acts(t) || refreshes(t))) {
    shape.push(`GroupCard: ${slot === 3 ? 'intend' : 'flag'} must run ${tool} on the card's own group`);
  }
}

/** Checks one call; marks the strings that stand as ids, so the text rules leave them alone. Shape errors need the whole program. */
function checkCall(node: Comp, known: Known, statements: Statements, ids: Set<ASTNode>, shown: Set<string>, errors: string[], shape: string[], bindings: Bindings) {
  const [first, second, third] = node.args;
  const id = (arg: ASTNode | undefined, allowed: readonly string[], what: string): void => {
    const value = str(arg);
    if (arg && value !== null) ids.add(arg);
    if (value === null || !allowed.includes(value)) shape.push(`${node.name}: unknown ${what} ${JSON.stringify(value)}`);
  };
  if (!CALLS.has(node.name) && !Object.hasOwn(views, node.name)) {
    errors.push(`unknown component "${node.name}"`);
  } else if (node.name === 'Query') {
    id(first, ['group', 'probe'], 'query tool');
    if (str(first) === 'group') {
      id(entry(second, 'id'), known.groupIds, 'group id');
      shown.add(str(entry(second, 'id')) ?? '');
    } else if (str(first) === 'probe') {
      id(entry(second, 'fn'), [known.functionId], 'function id');
      const args = entry(second, 'args');
      const bound = args?.k === 'Arr' && args.els.every((el) => el.k === 'StateRef');
      if (!bound || args.els.length !== known.params.length) {
        shape.push('probe: args must be one $variable per parameter, in parameter order');
      } else bindings.probe = args.els.map((el) => (el.k === 'StateRef' ? el.n : ''));
    }
  } else if (node.name === 'Mutation') {
    id(first, MUTATION_TOOLS, 'mutation tool');
    id(entry(second, 'group'), known.groupIds, 'group id');
  } else if (node.name === ROOT || node.name === 'Console') {
    id(first, [known.functionId], 'function id');
    if (node.name === 'Console' && queriedTool(statements, third) !== 'probe') {
      shape.push('Console: result must be a probe query');
    }
  } else if (Object.hasOwn(controls, node.name)) {
    id(first, known.params, 'parameter');
    if (second?.k !== 'StateRef') shape.push(`${node.name}: the value must be a $variable`);
    else bindings.controls.set(str(first) ?? '', second.n);
  } else if ((Object.hasOwn(groupViews, node.name) || node.name === 'GroupCard') && queriedTool(statements, first) !== 'group') {
    shape.push(`${node.name}: group must be a group query`);
  }
  if (node.name === 'GroupCard') {
    checkCardAction(statements, node, 3, 'mark_intended', shape);
    checkCardAction(statements, node, 4, 'flag', shape);
  }
}

/**
 * Checks a screen program for one function. Errors name what is not allowed: an unknown component, tool or id, a
 * number literal, a digit or more than MAX_TEXT characters in text, a group without a query, a view not fed by a
 * query, a console not bound to its probe, and whatever the OpenUI parser reports.
 *
 * `partial` checks the complete lines of a program still streaming: only the rules a later line cannot change
 * (unknown components, number literals, text). The whole program still needs the full check.
 */
export function lint(program: string, known: Known, { partial = false } = {}): LintResult {
  const errors: string[] = [];
  const shape: string[] = [];
  if (!partial) {
    const parsed = parser.parse(program);
    shape.push(...parsed.meta.errors.map((error) => error.message));
    if (!parsed.root) shape.push(`no root statement calling ${ROOT}`);
    if (parsed.meta.incomplete) shape.push('the program is cut off');
    for (const name of parsed.meta.unresolved) shape.push(`"${name}" is used but never defined`);
  }

  // Every statement, the orphaned ones included: the parser does not check what root does not reach.
  const statements: Statements = new Map(split(tokenize(program)).map((s) => [s.id, parseExpression(s.tokens)]));
  const ids = new Set<ASTNode>();
  const shown = new Set<string>();
  const bindings: Bindings = { controls: new Map(), probe: [] };
  for (const ast of statements.values()) {
    walkAST(ast, (node) => {
      if (node.k === 'Comp') checkCall(node, known, statements, ids, shown, errors, shape, bindings);
    });
  }
  // The console writes each parameter's value into its control's $variable: the probe must read that one.
  known.params.forEach((param, i) => {
    const bound = bindings.controls.get(param);
    if (bound && bindings.probe.length && bound !== bindings.probe[i]) shape.push(`Console: control ${param} is bound to ${bound}, the probe reads ${bindings.probe[i]}`);
  });
  for (const ast of statements.values()) {
    walkAST(ast, (node) => {
      if (node.k === 'Num') errors.push(`number literal ${node.v}`);
      if (node.k !== 'Str' || ids.has(node)) return;
      if (DIGIT.test(node.v)) errors.push(`digit in text ${JSON.stringify(node.v)}`);
      if (node.v.length > MAX_TEXT) errors.push(`text over ${MAX_TEXT} characters: ${JSON.stringify(node.v.slice(0, 40))}…`);
    });
  }
  for (const groupId of known.groupIds) if (!shown.has(groupId)) shape.push(`group ${groupId} is not shown`);
  if (!partial) errors.unshift(...shape);
  return errors.length ? { ok: false, errors } : { ok: true };
}
