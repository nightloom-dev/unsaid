/** Sandbox fixture (our own code): the module throws while it loads, with a message near the per-outcome cap. */
throw new Error('x'.repeat(200_000));

export const read = (): unknown => 1;
