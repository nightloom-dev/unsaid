import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, healthSchema } from '../../packages/api/src/index.ts';
import { fakeModel, ORIGIN, setup } from './fixtures/index.ts';
import { allowedOriginFrom } from './index.ts';

const SHA = 'a'.repeat(40);

describe('allowedOriginFrom', () => {
  it('takes ALLOWED_ORIGIN, else the Vercel production URL, else nothing', () => {
    const vercel = { VERCEL_PROJECT_PRODUCTION_URL: 'unsaid.vercel.app' };
    expect(allowedOriginFrom({ ALLOWED_ORIGIN: 'https://unsaid.dev', ...vercel })).toBe('https://unsaid.dev');
    expect(allowedOriginFrom({ ALLOWED_ORIGIN: '', ...vercel })).toBe('https://unsaid.vercel.app');
    expect(allowedOriginFrom({ ALLOWED_ORIGIN: '', VERCEL_PROJECT_PRODUCTION_URL: '' })).toBeUndefined();
    expect(allowedOriginFrom({})).toBeUndefined();
  });
});

describe('router', () => {
  it('GET /api/health gives engine, model and allowance, and never the key', async () => {
    for (const model of [null, fakeModel({})]) {
      const response = await setup({ model }).get('/api/health');
      expect(response.status).toBe(200);
      const body = healthSchema.parse(await response.json());
      expect(body).toEqual({ ok: true, engine: ENGINE_VERSION, model: model !== null, allowance: { left: 5 } });
    }
  });

  it('POST from another origin, or with no Origin, is refused on every path', async () => {
    const { deps } = setup();
    const call = setup(deps);
    const others: Record<string, string>[] = [{ origin: 'https://evil.example' }, { origin: `${ORIGIN}.evil.example` }, { origin: '' }];
    for (const headers of others) {
      for (const path of ['/api/health', '/api/analysis/plan', '/']) {
        const response = await call.post(path, {}, headers);
        expect(response.status).toBe(403);
        expect(await response.json()).toMatchObject({ error: { code: 'forbidden-origin' } });
      }
    }
  });

  it('refuses every POST when no origin is configured', async () => {
    const response = await setup({ allowedOrigin: undefined }).post('/api/analysis/plan', {}, { origin: 'null' });
    expect(response.status).toBe(403);
  });

  it('answers 405 and 404 with the error envelope', async () => {
    const { get, post } = setup();
    const wrongMethod = await post('/api/health', {});
    expect(wrongMethod.status).toBe(405);
    expect(await wrongMethod.json()).toMatchObject({ error: { code: 'method-not-allowed' } });
    expect((await get('/api/analysis/plan')).status).toBe(405);
    for (const path of ['/api', '/api/health/', '/api/nope', '/health']) {
      const response = await get(path);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: { code: 'not-found', message: `No route for ${path}` } });
    }
  });
});

describe('GitHub proxy', () => {
  function github() {
    const urls: string[] = [];
    const methods: (string | undefined)[] = [];
    const call = setup({
      github: {
        token: 'test-token',
        fetch: async (input, init) => {
          urls.push(String(input));
          methods.push(init?.method);
          expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-token');
          return Response.json({ message: 'API rate limit exceeded' }, { status: 403, headers: { 'x-ratelimit-remaining': '0' } });
        },
      },
    });
    return { ...call, urls, methods };
  }

  it('forwards the two GET shapes to api.github.com and passes the answer through', async () => {
    const { get, urls, methods } = github();
    const pulls = await get('/api/github/pulls/cross-org/image/74');
    expect(pulls.status).toBe(403);
    expect(await pulls.json()).toEqual({ message: 'API rate limit exceeded' });
    await get(`/api/github/compare/cross-org/image.js/${SHA}...${'b'.repeat(40)}`);
    expect(urls).toEqual([
      'https://api.github.com/repos/cross-org/image/pulls/74',
      `https://api.github.com/repos/cross-org/image.js/compare/${SHA}...${'b'.repeat(40)}`,
    ]);
    expect(methods).toEqual(['GET', 'GET']);
  });

  it('refuses every other path and method without calling GitHub', async () => {
    const { get, post, urls } = github();
    const refused = [
      '/api/github/repos/cross-org/image',
      '/api/github/pulls/cross-org/image/74/files',
      '/api/github/pulls/cross-org/image/0',
      '/api/github/pulls/../image/74',
      '/api/github/compare/cross-org/image/main...feature',
      `/api/github/compare/cross-org/image/${SHA}..${SHA}`,
    ];
    for (const path of refused) expect((await get(path)).status).toBe(404);
    expect((await post('/api/github/pulls/cross-org/image/74', {})).status).toBe(405);
    expect(urls).toEqual([]);
  });

  it('answers 502 when GitHub cannot be reached', async () => {
    const response = await setup().get('/api/github/pulls/cross-org/image/74');
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: 'upstream' } });
  });
});
