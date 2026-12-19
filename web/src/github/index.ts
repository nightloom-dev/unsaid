/**
 * GitHub adapter: a pull request link → the core's `PrSnapshot`, and a `FileReader` over its two commits.
 * Read only (INV-6): every request is a GET, there is no token in the client, and only these hosts are asked:
 * `api.github.com` (`pulls/{n}` and `compare/{base}...{head}`, 2 requests per pull request), our same-origin proxy
 * for those two shapes when GitHub answers 403 or 429, and `cdn.jsdelivr.net` then `raw.githubusercontent.com` for files.
 */
import type { FileReader, FileStatus, PrRef, PrSnapshot, Side } from '@unsaid/core';

/** What the adapter talks to. Tests inject a fake `fetch`; the defaults are the real hosts. */
export interface GithubOptions {
  fetch?: typeof fetch;
  /** Base of the REST API. */
  api?: string;
  /** Base of the same-origin fallback proxy (stream C): `${proxy}/pulls/o/r/n` and `${proxy}/compare/o/r/base...head`. */
  proxy?: string;
  /** File URL builders, tried in order. */
  fileHosts?: ((ref: PrRef, sha: string, path: string) => string)[];
}

const API = 'https://api.github.com';
const PROXY = '/api/github';
const FILE_HOSTS = [
  (ref: PrRef, sha: string, path: string) => `https://cdn.jsdelivr.net/gh/${ref.owner}/${ref.repo}@${sha}/${path}`,
  (ref: PrRef, sha: string, path: string) => `https://raw.githubusercontent.com/${ref.owner}/${ref.repo}/${sha}/${path}`,
];

const NAME = '[A-Za-z0-9_.-]+';
const LINK = new RegExp(`^(?:https?://)?(?:www\\.)?github\\.com/(${NAME})/(${NAME})/pull/(\\d+)(?:/(?:files|commits|checks))?/?(?:[?#].*)?$`);

/** `https://github.com/o/r/pull/12`, with or without `/files`, `/commits`, `/checks`, a query or a hash → `{ o, r, 12 }`. Anything else → `null`. */
export function parsePrUrl(text: string): PrRef | null {
  const match = LINK.exec(text.trim());
  if (!match) return null;
  const [, owner = '', repo = '', number = ''] = match;
  const n = Number(number);
  return n > 0 && Number.isSafeInteger(n) ? { owner, repo, number: n } : null;
}

const fetcher = (options: GithubOptions): typeof fetch => options.fetch ?? globalThis.fetch.bind(globalThis);
const segments = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

/** GET one JSON document: GitHub first, the proxy on 403, 429 or a network failure. */
async function getJson(direct: string, viaProxy: string, options: GithubOptions): Promise<unknown> {
  const get = fetcher(options);
  const ask = (url: string) => get(url, { method: 'GET', headers: { accept: 'application/vnd.github+json' } });
  let response = await ask(direct).catch(() => null);
  if (response === null || response.status === 403 || response.status === 429) response = await ask(viaProxy);
  if (response.status === 404) throw new Error(`GitHub has no public pull request at ${direct}`);
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${direct}`);
  return response.json();
}

type Json = Record<string, unknown>;
const obj = (value: unknown): Json => (typeof value === 'object' && value !== null ? (value as Json) : {});
const str = (value: unknown, what: string): string => {
  if (typeof value !== 'string') throw new Error(`GitHub answer has no ${what}`);
  return value;
};

/** Two GET requests: the pull request, then the compare of its base and head (which also gives the merge base). */
export async function loadSnapshot(ref: PrRef, options: GithubOptions = {}): Promise<PrSnapshot> {
  const [api, proxy] = [options.api ?? API, options.proxy ?? PROXY];
  const { owner, repo, number } = ref;
  const pull = obj(await getJson(`${api}/repos/${owner}/${repo}/pulls/${number}`, `${proxy}/pulls/${owner}/${repo}/${number}`, options));
  const [base, head] = [str(obj(pull['base'])['sha'], 'base.sha'), str(obj(pull['head'])['sha'], 'head.sha')];
  const basehead = `${base}...${head}`;
  const compare = obj(await getJson(`${api}/repos/${owner}/${repo}/compare/${basehead}`, `${proxy}/compare/${owner}/${repo}/${basehead}`, options));
  const files = Array.isArray(compare['files']) ? compare['files'].map(obj) : [];
  const commits = Array.isArray(compare['commits']) ? compare['commits'].map(obj) : [];
  return {
    ref: { owner, repo, number },
    url: typeof pull['html_url'] === 'string' ? pull['html_url'] : `https://github.com/${owner}/${repo}/pull/${number}`,
    title: str(pull['title'], 'title'),
    body: typeof pull['body'] === 'string' ? pull['body'] : '',
    author: typeof obj(pull['user'])['login'] === 'string' ? String(obj(pull['user'])['login']) : '',
    merged: pull['merged'] === true,
    oldSha: str(obj(compare['merge_base_commit'])['sha'], 'merge_base_commit.sha'),
    newSha: head,
    commits: commits.map((c) => ({ sha: str(c['sha'], 'commit sha'), message: String(obj(c['commit'])['message'] ?? '') })),
    files: files.map((f) => {
      const status = str(f['status'], 'file status') as FileStatus;
      const previous = typeof f['previous_filename'] === 'string' ? f['previous_filename'] : undefined;
      return {
        path: str(f['filename'], 'filename'),
        status,
        ...((status === 'renamed' || status === 'copied') && previous !== undefined ? { previousPath: previous } : {}),
      };
    }),
  };
}

/**
 * Reads a file at the side's commit: jsDelivr, then raw.githubusercontent.com. A 404 from a host means "no such file"
 * (`null`); any other failure moves on to the next host; when every host failed the promise rejects naming the last URL.
 * Answers are cached per side and path.
 */
export function reader(snapshot: PrSnapshot, options: GithubOptions = {}): FileReader {
  const get = fetcher(options);
  const hosts = options.fileHosts ?? FILE_HOSTS;
  const cache = new Map<string, Promise<string | null>>();
  const fetchFile = async (side: Side, path: string): Promise<string | null> => {
    const sha = side === 'old' ? snapshot.oldSha : snapshot.newSha;
    let last = '';
    for (const host of hosts) {
      last = host(snapshot.ref, sha, segments(path));
      const response = await get(last, { method: 'GET' }).catch(() => null);
      if (response?.status === 404) return null;
      if (response?.ok) return response.text();
    }
    throw new Error(`could not load ${last}`);
  };
  return (side, path) => {
    const key = `${side}:${path}`;
    let answer = cache.get(key);
    if (answer === undefined) {
      answer = fetchFile(side, path);
      cache.set(key, answer);
      answer.catch(() => cache.delete(key));
    }
    return answer;
  };
}
