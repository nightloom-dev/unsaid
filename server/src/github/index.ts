// The GitHub fallback: the browser calls GitHub itself and comes here only when it is rate limited (AC-23).
// GET only, two path shapes, GitHub's JSON as is. Never a write (INV-6).
import { compareProxySchema, pullsProxySchema } from '../../../packages/api/src/index.ts';

export interface GithubDeps {
  fetch: typeof fetch;
  /** Raises GitHub's limit for the proxy. Optional. */
  token: string | undefined;
}

const PULLS = /^\/api\/github\/pulls\/([^/]+)\/([^/]+)\/([^/]+)$/;
const COMPARE = /^\/api\/github\/compare\/([^/]+)\/([^/]+)\/([^/.]+)\.\.\.([^/.]+)$/;

/** The api.github.com URL for a proxy path, or null when the path is not one of the two shapes. */
export function githubUrl(pathname: string): string | null {
  const pulls = PULLS.exec(pathname);
  if (pulls) {
    const ref = pullsProxySchema.safeParse({ owner: pulls[1], repo: pulls[2], number: Number(pulls[3]) });
    return ref.success ? `https://api.github.com/repos/${ref.data.owner}/${ref.data.repo}/pulls/${ref.data.number}` : null;
  }
  const compare = COMPARE.exec(pathname);
  if (compare) {
    const ref = compareProxySchema.safeParse({ owner: compare[1], repo: compare[2], base: compare[3], head: compare[4] });
    return ref.success
      ? `https://api.github.com/repos/${ref.data.owner}/${ref.data.repo}/compare/${ref.data.base}...${ref.data.head}`
      : null;
  }
  return null;
}

/** GitHub's answer with its status and body as they are. Throws when GitHub cannot be reached. */
export async function forward(url: string, deps: GithubDeps): Promise<Response> {
  const headers: Record<string, string> = {
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'unsaid',
  };
  if (deps.token) headers.authorization = `Bearer ${deps.token}`;
  const upstream = await deps.fetch(url, { method: 'GET', headers });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' },
  });
}
