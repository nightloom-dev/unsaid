// The web dev server for the engine specs: the app's own config, plus the dependencies of the harness page, so the
// first page load does not trigger a dependency re-optimisation and a reload in the middle of a spec.
import { mergeConfig } from 'vite';
import web from '../../web/vite.config.ts';

export default mergeConfig(web, {
  root: new URL('../../web', import.meta.url).pathname,
  optimizeDeps: { include: ['esbuild-wasm/esm/browser.js', 'zod', 'fast-check', 'pure-rand/generator/xoroshiro128plus'] },
});
