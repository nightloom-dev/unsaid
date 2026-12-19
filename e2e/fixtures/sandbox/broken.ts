/** Sandbox fixture (our own code): the module throws while it loads. */
const settings = JSON.parse('{ not json');

export const read = (): unknown => settings;
