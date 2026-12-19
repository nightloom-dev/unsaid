import type { ArrowFunction, FunctionDeclaration, FunctionExpression, Node, SourceFile, Statement } from 'typescript';

/** The TypeScript compiler API, used as a parser only. */
export type TS = typeof import('typescript');

/** A function with a body: a declaration, a function expression or an arrow. */
export type Fn = FunctionDeclaration | FunctionExpression | ArrowFunction;

/** One top-level value declaration of a file. */
export interface Decl {
  name: string;
  /** The declaration node (for `const f = …`: the declarator). */
  node: Node;
  /** The function, when the declaration is one. */
  fn: Fn | null;
  /** The whole statement as written. */
  source: string;
  /** The tokens of the declaration joined by one space: comments and whitespace do not count. */
  text: string;
  /** Names used inside, outside type positions and property names. */
  refs: Set<string>;
  /** Declared with `let` or `var`. */
  mutable: boolean;
}

/** One imported name: where it comes from and what it is called there (`default`, `*` or a name). */
export interface ImportRef {
  from: string;
  name: string;
  typeOnly: boolean;
}

/** Where an exported name leads: a declaration of this file, or a name of another module. */
export type ExportRef = { local: string } | { from: string; name: string };

/** What discovery needs from one parsed file. */
export interface Module {
  path: string;
  file: SourceFile;
  decls: Map<string, Decl>;
  /** Type aliases, interfaces, enums and classes by name. */
  types: Map<string, Node>;
  imports: Map<string, ImportRef>;
  exports: Map<string, ExportRef>;
}

/** The tokens of a node joined by one space: comments, whitespace and trailing commas do not count. */
function tokenText(ts: TS, node: Node, file: SourceFile): string {
  const out: string[] = [];
  const visit = (n: Node): void => {
    if (ts.isJSDoc(n)) return;
    const children = n.getChildren(file);
    if (children.length === 0) {
      if (n.end > n.getStart(file)) out.push(file.text.slice(n.getStart(file), n.end));
    } else children.forEach(visit);
  };
  visit(node);
  // A comma before a closing bracket is layout, not code.
  return out.filter((token, i) => token !== ',' || !/^[)\]}]$/.test(out[i + 1] ?? '')).join(' ');
}

/** Calls `use` for every identifier that is used as a value: not in a type, not as a property name. */
export function eachValueName(ts: TS, node: Node, use: (name: string, at: Node) => void): void {
  const visit = (n: Node): void => {
    if (ts.isTypeNode(n)) return;
    if (ts.isIdentifier(n)) {
      const parent = n.parent;
      const isPropertyName =
        (ts.isPropertyAccessExpression(parent) && parent.name === n) ||
        (ts.isPropertyAssignment(parent) && parent.name === n) ||
        (ts.isMethodDeclaration(parent) && parent.name === n);
      if (!isPropertyName) use(n.text, n);
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
}

const scriptKind = (ts: TS, path: string): number => {
  if (/\.(tsx|jsx)$/.test(path)) return ts.ScriptKind.TSX;
  return /\.(js|mjs)$/.test(path) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
};

/** Parses one file and lists its top-level declarations, imports and exports. Nothing is evaluated. */
export function parseModule(ts: TS, path: string, text: string): Module {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, scriptKind(ts, path));
  const module: Module = { path, file, decls: new Map(), types: new Map(), imports: new Map(), exports: new Map() };
  const has = (statement: Statement, kind: number): boolean =>
    ts.canHaveModifiers(statement) && (ts.getModifiers(statement) ?? []).some((modifier) => modifier.kind === kind);
  const declare = (name: string, node: Node, fn: Fn | null, statement: Statement, mutable = false): void => {
    const refs = new Set<string>();
    eachValueName(ts, node, (used) => refs.add(used));
    module.decls.set(name, { name, node, fn, source: statement.getText(file), text: tokenText(ts, node, file), refs, mutable });
  };

  for (const statement of file.statements) {
    const exported = has(statement, ts.SyntaxKind.ExportKeyword);
    const isDefault = has(statement, ts.SyntaxKind.DefaultKeyword);
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const from = statement.moduleSpecifier.text;
      const clause = statement.importClause;
      const typeOnly = clause?.isTypeOnly ?? false;
      if (clause?.name) module.imports.set(clause.name.text, { from, name: 'default', typeOnly });
      const bindings = clause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) module.imports.set(bindings.name.text, { from, name: '*', typeOnly });
      if (bindings && ts.isNamedImports(bindings)) {
        for (const element of bindings.elements) {
          const name = (element.propertyName ?? element.name).text;
          module.imports.set(element.name.text, { from, name, typeOnly: typeOnly || element.isTypeOnly });
        }
      }
    } else if (ts.isFunctionDeclaration(statement)) {
      if (statement.body === undefined) continue;
      const name = statement.name?.text ?? 'default';
      declare(name, statement, statement, statement);
      if (exported) module.exports.set(isDefault ? 'default' : name, { local: name });
    } else if (ts.isVariableStatement(statement)) {
      const mutable = (statement.declarationList.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== ts.NodeFlags.Const;
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) continue;
        const init = declaration.initializer;
        const fn = init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) ? init : null;
        declare(declaration.name.text, declaration, fn, statement, mutable);
        if (exported) module.exports.set(declaration.name.text, { local: declaration.name.text });
      }
    } else if (ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement)) {
      if (statement.name === undefined) continue;
      module.types.set(statement.name.text, statement);
      declare(statement.name.text, statement, null, statement);
    } else if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
      module.types.set(statement.name.text, statement);
    } else if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      const from = statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : null;
      for (const element of statement.exportClause.elements) {
        const name = (element.propertyName ?? element.name).text;
        module.exports.set(element.name.text, from === null ? { local: name } : { from, name });
      }
    } else if (ts.isExportAssignment(statement) && !statement.isExportEquals) {
      const value = statement.expression;
      if (ts.isIdentifier(value)) module.exports.set('default', { local: value.text });
      else if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) {
        declare('default', value, value, statement);
        module.exports.set('default', { local: 'default' });
      }
    }
  }
  return module;
}

/** A declaration and every top-level declaration of its file that it uses, directly or through others. The first one is `decl` itself. */
export function reach(module: Module, decl: Decl): Decl[] {
  const seen = new Set<Decl>([decl]);
  for (const current of seen) {
    for (const name of current.refs) {
      const next = module.decls.get(name);
      if (next !== undefined) seen.add(next);
    }
  }
  return [...seen];
}
