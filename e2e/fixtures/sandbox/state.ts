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
    // Ways around the instance: prototypes, and Temporal.
    Crypto.prototype.getRandomValues.call(crypto, new Uint8Array(2)),
    Performance.prototype.now.call(performance),
    temporal.Now.instant().epochMilliseconds,
    temporal.Now.timeZoneId(),
    String(temporal.Now.plainDateISO()),
    String(temporal.Now.zonedDateTimeISO()),
    temporal.Instant.fromEpochMilliseconds(0).toLocaleString(),
    // A format with no date, a mark and an event's time stamp read the clock too.
    new Intl.DateTimeFormat().format(),
    new Intl.DateTimeFormat('en-US', { timeStyle: 'medium' }).formatToParts().map((p) => p.value).join(''),
    performance.mark('stamp').startTime,
    new Event('x').timeStamp,
  ];
}

/** Temporal is newer than the TypeScript library of this repo. */
const temporal = (globalThis as unknown as { Temporal: TemporalLike }).Temporal;
interface TemporalLike {
  Now: { instant(): { epochMilliseconds: number }; timeZoneId(): string; plainDateISO(): unknown; zonedDateTimeISO(): unknown };
  Instant: { fromEpochMilliseconds(ms: number): { toLocaleString(): string } };
}
