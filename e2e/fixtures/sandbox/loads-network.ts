/** Sandbox fixture (our own code): the module reaches for the network while it loads. */
const config = fetch('https://example.com/config.json');

export const ready = (): boolean => config instanceof Promise;
