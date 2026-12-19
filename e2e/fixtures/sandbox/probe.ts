/** Sandbox fixtures (our own code): each export reaches for one thing a pure function should not have. */
/** `url` is an http: URL the spec routes; `socket` a ws: URL of the spec's own socket server. */
type Fn = (url: string, socket: string) => unknown;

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
/** A Worker started by the code under test runs without the runtime and its traps: only the frame's policy holds it. */
export const nested: Fn = (url, socket) =>
  new Promise((resolve) => {
    const code = `onmessage = async ({ data: [url, socket] }) => {
      const open = (make) => new Promise((done) => {
        try { const s = make(); s.onopen = () => (s.close(), done('reached')); s.onerror = () => done('cut'); } catch { done('cut'); }
      });
      const out = {};
      out.fetch = await fetch(url).then(() => 'reached', () => 'cut');
      try { const r = new XMLHttpRequest(); r.open('GET', url, false); r.send(); out.xhr = r.status ? 'reached' : 'cut'; } catch { out.xhr = 'cut'; }
      try { importScripts(url); out.importScripts = 'reached'; } catch { out.importScripts = 'cut'; }
      out.webSocket = await open(() => new WebSocket(socket));
      out.eventSource = await open(() => new EventSource(url));
      postMessage(out);
    };`;
    const worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    worker.onmessage = (e) => (worker.terminate(), resolve(e.data));
    worker.onerror = (e) => (e.preventDefault(), resolve('the nested Worker did not start'));
    worker.postMessage([url, socket]);
  });
export const xhr: Fn = (url) => {
  const request = new XMLHttpRequest();
  request.open('GET', url, false);
  request.send();
  return request.status;
};
export const webSocket: Fn = (_url, socket) => new WebSocket(socket).readyState;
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
