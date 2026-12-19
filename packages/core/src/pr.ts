/** Which pull request: `github.com/<owner>/<repo>/pull/<number>`. */
export interface PrRef {
  owner: string;
  repo: string;
  number: number;
}

/** One of the two versions under comparison: `old` is the merge base, `new` is the head of the pull request. */
export type Side = 'old' | 'new';

/** How a file changed between the two sides, as the GitHub compare endpoint names it. */
export type FileStatus = 'added' | 'removed' | 'modified' | 'renamed' | 'copied' | 'changed' | 'unchanged';

/** One commit of the pull request: full SHA and the whole commit message. */
export interface PrCommit {
  sha: string;
  message: string;
}

/** One changed file. Paths are relative to the repo root, with `/`, without a leading `./`. */
export interface PrFile {
  /** Path on the new side (for a removed file: the path it had on the old side). */
  path: string;
  /** Path on the old side; present only when `status` is `renamed` or `copied`. */
  previousPath?: string;
  status: FileStatus;
}

/** Everything the engine knows about a pull request. Plain JSON, so it can be stored in a gallery file as is. */
export interface PrSnapshot {
  ref: PrRef;
  /** Link to the pull request page on GitHub. */
  url: string;
  title: string;
  /** The description as written, markdown included; an empty string when the pull request has none. */
  body: string;
  /** Login of the account that opened the pull request. */
  author: string;
  merged: boolean;
  /** Full SHA of the merge base of the base branch and the head: the `old` side. */
  oldSha: string;
  /** Full SHA of the head commit: the `new` side. */
  newSha: string;
  /** Commits of the pull request, oldest first. */
  commits: PrCommit[];
  /** Files changed between `oldSha` and `newSha`, in the order GitHub lists them. */
  files: PrFile[];
}

/**
 * Port: reads one text file at one side's commit. The core defines it; `web/src/github` implements it.
 *
 * The implementer promises:
 * - `path` is relative to the repo root, as in `PrFile.path`; the answer is the whole file as text.
 * - `null` means the file does not exist at that commit. It is an answer, not an error.
 * - The promise rejects only when the file could not be fetched at all (every host failed); the error message names the URL.
 * - The same `(side, path)` always gives the same answer, so the reader may cache, and calls may overlap in any order.
 *
 * The caller promises: it only reads, and it treats the text as data. It never evaluates it.
 */
export type FileReader = (side: Side, path: string) => Promise<string | null>;
