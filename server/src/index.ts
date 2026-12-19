// The server's only entry: handle(Request) → Response. The Vercel function and the dev runner both call it.
// Routes: GET /api/health, POST /api/analysis/{plan,labels,screen}, GET /api/github/{pulls,compare}/….
import { getCache } from '@vercel/functions';
import { ENGINE_VERSION } from '../../packages/api/src/index.ts';
import { errorResponse, labels, plan, screen } from './analysis.ts';
import type { AnalysisDeps } from './analysis.ts';
import { forward, githubUrl } from './github/index.ts';
import type { GithubDeps } from './github/index.ts';
import { anthropicModel } from './model/index.ts';
import { allowanceLeft, limitsFrom } from './store/index.ts';

export type Deps = AnalysisDeps & {
  /** The one origin whose POST requests are accepted. Undefined: every POST is refused. */
  allowedOrigin: string | undefined;
  github: GithubDeps;
};

type Env = Record<string, string | undefined>;

/** `ALLOWED_ORIGIN` when set; else the production URL Vercel sets on every deployment; else undefined. */
export function allowedOriginFrom(env: Env): string | undefined {
  if (env.ALLOWED_ORIGIN) return env.ALLOWED_ORIGIN;
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return undefined;
}

/** The real dependencies: Claude when the key is set, Vercel Runtime Cache, GitHub through fetch. */
export function depsFromEnv(env: Env): Deps {
  return {
    allowedOrigin: allowedOriginFrom(env),
    model: env.ANTHROPIC_API_KEY ? anthropicModel(env.ANTHROPIC_API_KEY) : null,
    store: getCache({ namespace: 'unsaid' }),
    limits: limitsFrom(env),
    github: { fetch: (input, init) => fetch(input, init), token: env.GITHUB_TOKEN || undefined },
  };
}

type Route = { method: 'GET' | 'POST'; run: (request: Request, ip: string) => Promise<Response> };

export function createHandler(deps: Deps): (request: Request) => Promise<Response> {
  const routes: Record<string, Route> = {
    '/api/health': {
      method: 'GET',
      run: async (_, ip) =>
        Response.json({
          ok: true,
          engine: ENGINE_VERSION,
          model: deps.model !== null,
          allowance: { left: await allowanceLeft(deps.store, deps.limits, ip, new Date()) },
        }),
    },
    '/api/analysis/plan': { method: 'POST', run: (request, ip) => plan(deps, request, ip) },
    '/api/analysis/labels': { method: 'POST', run: (request, ip) => labels(deps, request, ip) },
    '/api/analysis/screen': { method: 'POST', run: (request, ip) => screen(deps, request, ip) },
  };
  return async (request) => {
    // First of all, before the route is looked up or the body is read.
    if (request.method === 'POST' && (!deps.allowedOrigin || request.headers.get('origin') !== deps.allowedOrigin)) {
      return errorResponse('forbidden-origin', 'This origin may not call the API');
    }
    const { pathname } = new URL(request.url);
    // Vercel sets x-real-ip to the client address; without it (local dev) every caller is one.
    const ip = request.headers.get('x-real-ip') ?? 'local';
    try {
      if (pathname.startsWith('/api/github/')) {
        if (request.method !== 'GET') return errorResponse('method-not-allowed', 'The GitHub proxy accepts GET only');
        const url = githubUrl(pathname);
        return url ? await forward(url, deps.github) : errorResponse('not-found', `No route for ${pathname}`);
      }
      const route = routes[pathname];
      if (!route) return errorResponse('not-found', `No route for ${pathname}`);
      if (request.method !== route.method) {
        return errorResponse('method-not-allowed', `${pathname} accepts ${route.method} only`);
      }
      return await route.run(request, ip);
    } catch (error) {
      // GitHub or the cache could not be reached. The model steps never throw: they degrade.
      console.error(`${pathname}:`, error instanceof Error ? error.message : error);
      return errorResponse('upstream', 'A service behind the API did not answer');
    }
  };
}

export const handle: (request: Request) => Promise<Response> = createHandler(depsFromEnv(process.env));
