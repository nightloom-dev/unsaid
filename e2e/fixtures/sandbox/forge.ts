/** Sandbox fixtures (our own code): code that tries to put its own messages or huge values in front of the host. */
type Post = (message: unknown, transfer?: Transferable[]) => void;
/** The first `postMessage` on the prototype chain, around the one on the global; the global's when there is none (Chromium keeps it on the global only). */
function original(): Post {
  for (let o = Object.getPrototypeOf(globalThis) as object | null; o; o = Object.getPrototypeOf(o)) {
    const found = Object.getOwnPropertyDescriptor(o, 'postMessage')?.value as Post | undefined;
    if (typeof found === 'function') return found;
  }
  return (globalThis as unknown as { postMessage: Post }).postMessage;
}
const post = (message: unknown, transfer: Transferable[] = []) => original().call(globalThis, message, transfer);

/** 40 levels, each pointing twice at the next: tiny as a structured clone, 2^40 nodes when walked as a tree. */
function dag(): object {
  let node: object = {};
  for (let i = 0; i < 40; i += 1) node = { a: node, b: node };
  return node;
}
const forged = (value: unknown) => [
  { id: 1, outcome: { kind: 'return', value } },
  ['ready', value],
  ['failed', value],
  [0, value],
  { ready: true, exports: value },
];

export function forgeDag(): string {
  for (const message of forged(dag())) post(message);
  return 'posted';
}
export function forgeCycle(): string {
  const cycle: Record<string, unknown> = {};
  cycle['self'] = cycle;
  for (const message of forged(cycle)) post(message);
  return 'posted';
}
export function forgePort(): string {
  const { port1 } = new MessageChannel();
  post(['ready', 'x'], [port1]);
  return 'posted';
}
export const forgeDirect = (): string => (postMessage('x', '*'), 'posted');
export const listen = (): string => ((globalThis as unknown as { onmessage: unknown }).onmessage = () => 'mine', 'listening');
export const returnDag = (): object => dag();
export const huge = (length: number): string => 'x'.repeat(length);
export const small = (): number => 1;
