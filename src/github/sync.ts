import { merge, parseReleases, parseRepo, repoKey, type Facts, type ProjectFacts } from "./facts";

/**
 * One refresh of the GitHub facts behind /contraband, from the browser. Plain GET
 * requests to GitHub's public REST API: no token, no cookies, no referrer,
 * nothing about the visitor. Only the repositories /contraband names are ever
 * requested; nothing a visitor types reaches this code.
 */

/** How long release facts count as fresh. A visitor exploring the site asks GitHub at most this often. */
export const FRESH_FOR = 6 * 60 * 60 * 1000;
/** Licence, language, stars and last push change slowly: those are read once a day. */
const REPO_FRESH_FOR = 24 * 60 * 60 * 1000;
const TIMEOUT = 8000;
const PARALLEL = 3;

export interface SyncResult {
  facts: Facts;
  /** Repositories read just now. */
  read: string[];
  /** GitHub asked us to wait (rate limit): no more requests before this time. */
  blockedUntil?: number;
  /** Something could not be read. Older facts were kept. */
  failed: boolean;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

class RateLimited extends Error {
  readonly until: number;
  constructor(until: number) {
    super("rate limited");
    this.until = until;
  }
}

function waitUntil(res: Response, now: number): number {
  const retry = Number(res.headers.get("retry-after"));
  if (retry > 0) return now + retry * 1000;
  const reset = Number(res.headers.get("x-ratelimit-reset"));
  if (reset > 0) return reset * 1000;
  return now + 60 * 60 * 1000;
}

async function getJson(fetcher: Fetch, path: string, now: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetcher(`https://api.github.com${path}`, {
      headers: { Accept: "application/vnd.github+json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    if (res.status === 429 || (res.status === 403 && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after")))) {
      throw new RateLimited(waitUntil(res, now));
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** True when every wanted repository has facts younger than FRESH_FOR. */
export function isFresh(facts: Facts, repos: string[], now: number): boolean {
  return repos.every((name) => {
    const entry = facts.repos[repoKey(name)];
    return entry !== undefined && now - Date.parse(entry.checkedAt) < FRESH_FOR;
  });
}

export async function sync(repos: string[], known: Facts, { fetcher = fetch, now = Date.now() }: { fetcher?: Fetch; now?: number } = {}): Promise<SyncResult> {
  const fresh: Record<string, ProjectFacts> = {};
  const read: string[] = [];
  let failed = false;
  let blockedUntil: number | undefined;
  const queue = repos.filter((name) => {
    const entry = known.repos[repoKey(name)];
    return !entry || now - Date.parse(entry.checkedAt) >= FRESH_FOR;
  });

  const worker = async () => {
    while (queue.length > 0 && blockedUntil === undefined) {
      const name = queue.shift()!;
      const before = known.repos[repoKey(name)];
      const repoDue = !before?.repo || !before.repoCheckedAt || now - Date.parse(before.repoCheckedAt) >= REPO_FRESH_FOR;
      try {
        const [repo, releases] = await Promise.all([
          repoDue ? getJson(fetcher, `/repos/${name}`, now) : Promise.resolve(undefined),
          getJson(fetcher, `/repos/${name}/releases?per_page=30`, now),
        ]);
        const facts = repoDue ? parseRepo(repo) : before?.repo;
        if (!facts) throw new Error("not a public repository");
        const at = new Date(now).toISOString();
        fresh[repoKey(name)] = { repo: facts, releases: parseReleases(releases), checkedAt: at, repoCheckedAt: repoDue ? at : before?.repoCheckedAt };
        read.push(name);
      } catch (err) {
        failed = true;
        if (err instanceof RateLimited) blockedUntil = err.until;
        // offline or blocked: the rest would fail the same way
        if (err instanceof TypeError || (err instanceof DOMException && err.name === "AbortError")) queue.length = 0;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
  return { facts: merge(known, { fetchedAt: null, repos: fresh }), read, blockedUntil, failed };
}
