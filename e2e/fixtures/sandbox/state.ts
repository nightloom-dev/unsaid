/** Sandbox fixtures (our own code): module state, a call that never ends, a promise that never settles, values both ways. */
let calls = 0;

export const count = (): number => (calls += 1);
export function hang(text: string): number {
  if (text === 'hang') for (;;);
  return text.length;
}
export const never = (): Promise<never> => new Promise(() => {});
export const echo = (value: unknown): unknown => value;
export function fail(kind: string): never {
  if (kind === 'error') throw new RangeError('out of range');
  throw { kind };
}

/** Everything the surroundings could change between runs, sides or visitors. */
export function stamp(): unknown[] {
  return [
    Date.now(),
    new Date().toISOString(),
    String(new Date()),
    Date(),
    new Date(2024, 1, 30).toISOString(),
    new Date('2024-03-10T02:30').getTime(),
    Date.parse('Jan 2, 2024 10:00'),
    new Date('2024-07-01 12:00').getHours(),
    new Date(0).getTimezoneOffset(),
    new Date(0).toLocaleString(),
    new Intl.DateTimeFormat().resolvedOptions().timeZone,
    Intl.DateTimeFormat().format(new Date(0)),
    (1234.5).toLocaleString(),
    navigator.language,
    Math.random(),
    Math.random(),
    crypto.getRandomValues(new Uint8Array(4)),
    crypto.randomUUID(),
    performance.now(),
  ];
}
