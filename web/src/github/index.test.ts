import { describe, expect, it } from 'vitest';
import { FILE_LIMITS, loadSnapshot, parsePrUrl, reader } from './index.ts';

const BASE = 'b'.repeat(40);
const HEAD = 'c'.repeat(40);
const MERGE_BASE = 'd'.repeat(40);

/** Trimmed recorded answers: only the fields the adapter reads. */
const PULL = { html_url: 'https://github.com/o/r/pull/12', title: 'Speed up', body: null, user: { login: 'bot' }, merged: true, base: { sha: BASE }, head: { sha: HEAD } };
const COMPARE = {
  merge_base_commit: { sha: MERGE_BASE },
  commits: [{ sha: 'c1', commit: { message: 'first' } }],
  files: [
    { filename: 'src/a.ts', status: 'modified' },
    { filename: 'src/b.ts', previous_filename: 'src/old-b.ts', status: 'renamed' },
  ],
};

type Answer = { status: number; body?: unknown; headers?: Record<string, string> };

/** A fake `fetch` that logs every request and answers by URL. */
function fake(answer: (url: string) => Answer) {
  const log: { method: string; url: string }[] = [];
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    log.push({ method: init?.method ?? 'GET', url });
    const { status, body, headers } = answer(url);
    return new Response(status === 204 || body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
  }) as typeof fetch;
  return { fetchFn, log };
}

/** INV-6: the only request shapes the adapter may send. */
const ALLOWED = [
  /^https:\/\/api\.github\.com\/repos\/[\w.-]+\/[\w.-]+\/pulls\/\d+$/,
  /^https:\/\/api\.github\.com\/repos\/[\w.-]+\/[\w.-]+\/compare\/[0-9a-f]{40}\.\.\.[0-9a-f]{40}$/,
  /^\/api\/github\/pulls\/[\w.-]+\/[\w.-]+\/\d+$/,
  /^\/api\/github\/compare\/[\w.-]+\/[\w.-]+\/[0-9a-f]{40}\.\.\.[0-9a-f]{40}$/,
  /^https:\/\/cdn\.jsdelivr\.net\/gh\/[\w.-]+\/[\w.-]+@[0-9a-f]{40}\/.+$/,
  /^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[0-9a-f]{40}\/.+$/,
];
const onlyAllowed = (log: { method: string; url: string }[]) => {
  expect(log.every((r) => r.method === 'GET')).toBe(true);
  expect(log.filter((r) => !ALLOWED.some((shape) => shape.test(r.url)))).toStrictEqual([]);
};

describe('parsePrUrl', () => {
  it('reads pull request links, with or without /files', () => {
    expect(parsePrUrl('https://github.com/o/r/pull/12')).toStrictEqual({ owner: 'o', repo: 'r', number: 12 });
    expect(parsePrUrl(' https://github.com/WxboySuper/Graphical-Forecast-Creator/pull/930/files ')).toStrictEqual({
      owner: 'WxboySuper',
      repo: 'Graphical-Forecast-Creator',
      number: 930,
    });
    expect(parsePrUrl('github.com/a.b/c_d/pull/3#issuecomment-1')).toStrictEqual({ owner: 'a.b', repo: 'c_d', number: 3 });
  });

  it('refuses everything else', () => {
    for (const text of ['', 'o/r/12', 'https://github.com/../r/pull/1', 'https://github.com/o/../pull/1', 'https://github.com/o/r/issues/12', 'https://gitlab.com/o/r/pull/12', 'https://github.com/o/r/pull/0', 'https://github.com/o/r/pull/12/x']) {
      expect(parsePrUrl(text)).toBeNull();
    }
  });
});

describe('loadSnapshot', () => {
  it('makes exactly two GET requests; old is the merge base, new is the head (AC-02)', async () => {
    const { fetchFn, log } = fake((url) => ({ status: 200, body: url.includes('/compare/') ? COMPARE : PULL }));
    const snapshot = await loadSnapshot({ owner: 'o', repo: 'r', number: 12 }, { fetch: fetchFn });
    expect(log.map((r) => r.url)).toStrictEqual([
      'https://api.github.com/repos/o/r/pulls/12',
      `https://api.github.com/repos/o/r/compare/${BASE}...${HEAD}`,
    ]);
    onlyAllowed(log);
    expect(snapshot).toStrictEqual({
      ref: { owner: 'o', repo: 'r', number: 12 },
      url: 'https://github.com/o/r/pull/12',
      title: 'Speed up',
      body: '',
      author: 'bot',
      merged: true,
      oldSha: MERGE_BASE,
      newSha: HEAD,
      commits: [{ sha: 'c1', message: 'first' }],
      files: [
        { path: 'src/a.ts', status: 'modified' },
        { path: 'src/b.ts', previousPath: 'src/old-b.ts', status: 'renamed' },
      ],
    });
  });

  it('retries through the same-origin proxy when GitHub rate-limits (AC-23)', async () => {
    const { fetchFn, log } = fake((url) =>
      url.startsWith('https://api.github.com')
        ? { status: 403, body: { message: 'rate limit' }, headers: { 'x-ratelimit-remaining': '0' } }
        : { status: 200, body: url.includes('/compare/') ? COMPARE : PULL },
    );
    const snapshot = await loadSnapshot({ owner: 'o', repo: 'r', number: 12 }, { fetch: fetchFn });
    expect(snapshot.oldSha).toBe(MERGE_BASE);
    expect(log.map((r) => r.url)).toStrictEqual([
      'https://api.github.com/repos/o/r/pulls/12',
      '/api/github/pulls/o/r/12',
      `https://api.github.com/repos/o/r/compare/${BASE}...${HEAD}`,
      `/api/github/compare/o/r/${BASE}...${HEAD}`,
    ]);
    onlyAllowed(log);
  });

  it('refuses a bad reference or an answer without full SHAs before building any further URL', async () => {
    const { fetchFn, log } = fake((url) => ({ status: 200, body: url.includes('/compare/') ? COMPARE : { ...PULL, head: { sha: '../../x' } } }));
    await expect(loadSnapshot({ owner: '..', repo: 'r', number: 1 }, { fetch: fetchFn })).rejects.toThrow(/not a pull request reference/);
    await expect(loadSnapshot({ owner: 'o', repo: 'r', number: 12 }, { fetch: fetchFn })).rejects.toThrow(/no full head.sha/);
    expect(log.map((r) => r.url)).toStrictEqual(['https://api.github.com/repos/o/r/pulls/12']);
  });

  it('says so when the pull request does not exist', async () => {
    const { fetchFn } = fake(() => ({ status: 404, body: { message: 'Not Found' } }));
    await expect(loadSnapshot({ owner: 'o', repo: 'r', number: 1 }, { fetch: fetchFn })).rejects.toThrow(/no public pull request/);
  });
});

describe('reader', () => {
  const snapshot = { ref: { owner: 'o', repo: 'r', number: 1 }, oldSha: MERGE_BASE, newSha: HEAD } as Parameters<typeof reader>[0];

  it('reads each side at its own commit from jsDelivr, caches, and answers null for a missing file', async () => {
    const { fetchFn, log } = fake((url) => (url.endsWith('missing.ts') ? { status: 404 } : { status: 200, body: `text of ${url}` }));
    const read = reader(snapshot, { fetch: fetchFn });
    expect(await read('old', 'src/a b.ts')).toBe(`text of https://cdn.jsdelivr.net/gh/o/r@${MERGE_BASE}/src/a%20b.ts`);
    expect(await read('new', 'src/a.ts')).toBe(`text of https://cdn.jsdelivr.net/gh/o/r@${HEAD}/src/a.ts`);
    expect(await read('new', 'src/a.ts')).toContain(HEAD);
    expect(await read('new', 'missing.ts')).toBeNull();
    expect(log).toHaveLength(3);
    onlyAllowed(log);
  });

  it('falls back to raw.githubusercontent.com, and rejects naming the URL when every host fails', async () => {
    const { fetchFn, log } = fake((url) => (url.includes('jsdelivr') || url.endsWith('down.ts') ? { status: 503 } : { status: 200, body: 'raw' }));
    const read = reader(snapshot, { fetch: fetchFn });
    expect(await read('new', 'a.ts')).toBe('raw');
    await expect(read('new', 'down.ts')).rejects.toThrow(`could not load https://raw.githubusercontent.com/o/r/${HEAD}/down.ts`);
    onlyAllowed(log);
  });

  it('moves on from a host that does not answer in time, and keeps at most FILE_LIMITS.parallel requests in flight', async () => {
    let open = 0;
    let most = 0;
    const fetchFn = ((input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('jsdelivr') && url.endsWith('hangs.ts')) {
        return new Promise((_, fail) => init?.signal?.addEventListener('abort', () => fail(init.signal?.reason)));
      }
      most = Math.max(most, (open += 1));
      return new Promise((done) => setTimeout(() => done(new Response(url)), 2)).finally(() => (open -= 1));
    }) as typeof fetch;
    const read = reader(snapshot, { fetch: fetchFn, fileTimeoutMs: 20 });
    expect(await read('new', 'hangs.ts')).toBe(`https://raw.githubusercontent.com/o/r/${HEAD}/hangs.ts`);
    const texts = await Promise.all(Array.from({ length: 40 }, (_, i) => read('old', `f${i}.ts`)));
    expect(texts.every((text) => text?.includes('jsdelivr'))).toBe(true);
    expect(most).toBe(FILE_LIMITS.parallel);
  });

  it('refuses a snapshot whose SHA is not a full one', async () => {
    const { fetchFn, log } = fake(() => ({ status: 200, body: 'x' }));
    await expect(reader({ ...snapshot, newSha: 'main' }, { fetch: fetchFn })('new', 'a.ts')).rejects.toThrow(/no full new commit/);
    expect(log).toStrictEqual([]);
  });
});
