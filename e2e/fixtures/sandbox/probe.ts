/** Sandbox fixtures (our own code): each export reaches for one thing a pure function should not have. */
type Fn = (url: string) => unknown;

export const fetchUrl: Fn = async (url) => (await fetch(url)).status;
export const fetchCaught: Fn = async (url) => {
  try {
    await fetch(url);
    return 'reached';
  } catch {
    return 'caught';
  }
};
/** Goes around the trap on the global: only the frame's policy can stop this one. */
export const fetchAround: Fn = async (url) => {
  const proto = Object.getPrototypeOf(Object.getPrototypeOf(globalThis)) as { fetch: typeof fetch };
  return (await proto.fetch.call(globalThis, url)).status;
};
export const xhr: Fn = (url) => {
  const request = new XMLHttpRequest();
  request.open('GET', url, false);
  request.send();
  return request.status;
};
export const webSocket: Fn = (url) => new WebSocket(url.replace(/^http/, 'ws')).readyState;
export const eventSource: Fn = (url) => new EventSource(url).readyState;
export const scripts: Fn = (url) => {
  (globalThis as unknown as { importScripts(u: string): void }).importScripts(url);
  return 'loaded';
};
export const dynamicImport: Fn = async (url) => {
  await import(/* @vite-ignore */ url);
  return 'loaded';
};
export const indirectEval = (code: string): unknown => (0, eval)(code);
export const newFunction = (code: string): unknown => new Function(code)();
export const useDocument = (): unknown => document.title;
export const useProcess = (): unknown => process.cwd();
export const useLocation = (): unknown => location.href;
