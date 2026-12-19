import { canonical, isTagged, same } from '../../../codec/src/index.ts';
import type { Encoded } from '../../../codec/src/index.ts';
import { hash32, sameOutcome } from '../run.ts';
import type { ChangeKind, Example, Group, Outcome } from '../run.ts';

/** What makes two divergences the same behaviour change: the kind of change and where in the result it is. */
export interface Signature {
  kind: ChangeKind;
  path: string;
}

/** Most examples kept in a group. */
const MAX_EXAMPLES = 20;

function typeName(e: Encoded): string {
  if (e === null) return 'null';
  if (Array.isArray(e)) return 'array';
  if (typeof e !== 'object') return typeof e;
  if (!isTagged(e)) return 'object';
  if (e.$ === 'nan' || e.$ === 'inf' || e.$ === '-inf' || e.$ === '-0') return 'number';
  return e.$ === 'bytes' ? e.type : e.$ === 'instance' ? e.name : e.$;
}

/** The items of a list-like value: an array or a binary container. */
const itemsOf = (e: Encoded): Encoded[] | null => (Array.isArray(e) ? e : isTagged(e) && e.$ === 'bytes' ? e.values : null);
/** The fields of an object-like value: a plain object or the properties of an instance. */
const fieldsOf = (e: Encoded): { [key: string]: Encoded } | null => {
  if (e === null || typeof e !== 'object' || Array.isArray(e)) return null;
  return isTagged(e) ? (e.$ === 'instance' ? e.props : null) : e;
};
const accessor = (key: string): string => {
  const raw = key.startsWith('$$') ? key.slice(1) : key;
  return /^[A-Za-z_$][\w$]*$/.test(raw) ? `.${raw}` : `[${JSON.stringify(raw)}]`;
};

/** The first place where two different values differ, and how. */
function differ(a: Encoded, b: Encoded, path: string): Signature {
  const type = typeName(a);
  if (type !== typeName(b)) return { kind: 'type-changed', path };
  if (type === 'number' || type === 'bigint') return { kind: 'number-changed', path };
  if (type === 'string') return { kind: 'text-changed', path };
  const [listA, listB] = [itemsOf(a), itemsOf(b)];
  if (listA && listB) {
    if (listA.length !== listB.length) return { kind: 'length-changed', path };
    const sorted = (list: Encoded[]): string => list.map(canonical).sort().join(',');
    if (sorted(listA) === sorted(listB)) return { kind: 'order-changed', path };
    for (const [i, item] of listA.entries()) {
      const other = listB[i];
      if (other !== undefined && !same(item, other)) return differ(item, other, `${path}[]`);
    }
  }
  const [fieldsA, fieldsB] = [fieldsOf(a), fieldsOf(b)];
  if (fieldsA && fieldsB && same(Object.keys(fieldsA).sort(), Object.keys(fieldsB).sort())) {
    for (const key of Object.keys(fieldsA).sort()) {
      const [left, right] = [fieldsA[key], fieldsB[key]];
      if (left !== undefined && right !== undefined && !same(left, right)) return differ(left, right, path + accessor(key));
    }
  }
  return { kind: 'value-changed', path };
}

/** The signature of a divergence, or `null` when the two outcomes are the same. */
export function signature(old: Outcome, next: Outcome): Signature | null {
  if (sameOutcome(old, next)) return null;
  if (old.kind === 'timeout' || next.kind === 'timeout') return { kind: 'timeout-changed', path: '$' };
  if (old.kind === 'return' && next.kind === 'return') return differ(old.value, next.value, '$');
  if (old.kind === 'return' && next.kind === 'throw') return { kind: 'now-throws', path: '$' };
  if (old.kind === 'throw' && next.kind === 'return') return { kind: 'no-longer-throws', path: '$' };
  return { kind: old.kind === 'throw' && next.kind === 'throw' ? 'error-changed' : 'value-changed', path: '$' };
}

const PROPERTIES: [string, (arg: Encoded) => boolean][] = [
  ['is empty', (arg) => arg === '' || itemsOf(arg)?.length === 0],
  ['has an odd count of "', (arg) => typeof arg === 'string' && arg.split('"').length % 2 === 0],
  ['is not an integer', (arg) => typeof arg === 'number' && !Number.isInteger(arg)],
  ['is negative', (arg) => typeof arg === 'number' && arg < 0],
];

/** Properties of the arguments that hold for every example, as `<parameter> <property>`. */
function holdsFor(examples: Example[], paramNames: string[]): string[] {
  return paramNames.flatMap((name, i) =>
    PROPERTIES.filter(([, test]) =>
      examples.every((example) => {
        const arg = example.args[i];
        return arg !== undefined && test(arg);
      }),
    ).map(([label]) => `${name} ${label}`),
  );
}

/**
 * Puts divergences with the same signature into one group. `examples` are in the order they were found; a group keeps
 * the first `MAX_EXAMPLES`, and its `minimal` is the one with the shortest canonical arguments (the first of equals),
 * where shrinking starts. Largest group first, ties by id.
 */
export function group(functionId: string, examples: Example[], paramNames: string[]): Group[] {
  const bySignature = new Map<string, { signature: Signature; examples: Example[] }>();
  for (const example of examples) {
    const found = signature(example.old, example.new);
    if (found === null) continue;
    const key = `${found.kind}|${found.path}`;
    const entry = bySignature.get(key) ?? { signature: found, examples: [] };
    entry.examples.push(example);
    bySignature.set(key, entry);
  }
  return [...bySignature.entries()]
    .flatMap(([key, entry]): Group[] => {
      const size = (example: Example): number => canonical(example.args).length;
      const smallest = entry.examples.reduce<Example | undefined>((best, example) => (best && size(best) <= size(example) ? best : example), undefined);
      if (smallest === undefined) return [];
      return [
        {
          id: hash32(`${functionId}|${key}`).toString(16).padStart(8, '0'),
          functionId,
          kind: entry.signature.kind,
          path: entry.signature.path,
          count: entry.examples.length,
          minimal: smallest,
          examples: entry.examples.slice(0, MAX_EXAMPLES),
          holds: holdsFor(entry.examples, paramNames),
        },
      ];
    })
    .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
}
