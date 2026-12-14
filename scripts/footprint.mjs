// Build-time snapshot of my public GitHub record, for /about: the public
// repositories I own, my commits on their default branches over the last
// year, their releases and languages, and pull requests of mine merged into
// (or open on) other people's repositories. Written to generated/footprint.json;
// generated/footprint-summary.json is what the page reads up front.
//
// The browser never asks GitHub for any of this: the page loads at once from
// the snapshot, and the scheduled deploy keeps it current.
//
// Rules:
//   - read-only, public data only; forks and private repositories are never kept
//   - a repository whose last push hasn't moved since it was read is not read again,
//     so a rebuild costs a handful of requests, not dozens
//   - any failure keeps what was known before, for that repository or for all of it;
//     a rate limit stops reading and keeps the rest as it was
//   - GITHUB_TOKEN (set in CI) only raises the rate limit; it never reaches any output
//   - GITHUB_SNAPSHOT=off skips the network entirely
import {
  EMPTY_FOOTPRINT,
  parseCommitPage,
  parseContributions,
  parseFootprint,
  parseLanguages,
  parseOwnRepos,
  trimToYear,
  yearStart,
} from "../src/github/footprint.ts";
import { parseReleases } from "../src/github/facts.ts";

const API = "https://api.github.com";
/** 100 commits a page: past this many pages a repository's count is said to be "at least". */
const MAX_PAGES = 30;

class RateLimited extends Error {}

async function get(path) {
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "site-build" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`${API}${path}`, { headers, signal: AbortSignal.timeout(15_000) });
  if ((res.status === 403 || res.status === 429) && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after")))
    throw new RateLimited(`rate limited at ${path}`);
  // an empty repository has no commits to list
  if (res.status === 409) return [];
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

async function readCommits(name, login, since) {
  const minutes = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const json = await get(`/repos/${name}/commits?author=${encodeURIComponent(login)}&since=${since}&per_page=100&page=${page}`);
    const { minutes: some, count } = parseCommitPage(json, login);
    minutes.push(...some);
    if (count < 100) return { commits: minutes, truncated: false };
  }
  return { commits: minutes, truncated: true };
}

async function readRepo(listed, login, since) {
  // nothing pushed since the year began: no commits or releases can be in it
  const quiet = !listed.pushedAt || Date.parse(listed.pushedAt) < Date.parse(since);
  if (quiet) return { ...listed, languages: {}, releases: [], commits: [], truncated: false, readPushedAt: listed.pushedAt };
  const [languages, releases, commits] = await Promise.all([
    get(`/repos/${listed.name}/languages`),
    get(`/repos/${listed.name}/releases?per_page=100`),
    readCommits(listed.name, login, since),
  ]);
  return {
    ...listed,
    languages: parseLanguages(languages),
    releases: parseReleases(releases, 100).map(({ tag, version, url, publishedAt, prerelease }) => ({ tag, version, url, publishedAt, prerelease })),
    ...commits,
    readPushedAt: listed.pushedAt,
  };
}

/** Runs `work` over `items`, a few at a time. */
async function pool(items, size, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    while (queue.length) await work(queue.shift());
  }));
}

/**
 * @param {string} login the GitHub account
 * @param {unknown} previous the last snapshot, kept for anything that can't be read now
 */
export async function footprint(login, previous) {
  const before = parseFootprint(previous);
  const known = before.login.toLowerCase() === login.toLowerCase() ? before : { ...EMPTY_FOOTPRINT, login };
  if (process.env.GITHUB_SNAPSHOT === "off") {
    console.log("[footprint] skipped (GITHUB_SNAPSHOT=off)");
    return known;
  }

  const readAt = new Date().toISOString();
  const since = yearStart(readAt);
  let listed;
  try {
    listed = [];
    for (let page = 1; page <= 5; page++) {
      const json = await get(`/users/${encodeURIComponent(login)}/repos?type=owner&per_page=100&page=${page}`);
      listed.push(...parseOwnRepos(json, login));
      if (!Array.isArray(json) || json.length < 100) break;
    }
  } catch (err) {
    console.warn(`[footprint] could not list repositories: ${err.message}${known.readAt ? " (kept the previous snapshot)" : ""}`);
    return known;
  }

  const previousRepos = new Map(known.repos.map((repo) => [repo.name.toLowerCase(), repo]));
  const repos = new Map();
  let complete = true;
  let limited = false;
  let read = 0;
  await pool(listed, 4, async (entry) => {
    const old = previousRepos.get(entry.name.toLowerCase());
    // unchanged since it was read: what was read still stands (trimmed to the new year below)
    if (old && old.readPushedAt && old.readPushedAt === entry.pushedAt && Date.parse(old.createdAt) === Date.parse(entry.createdAt) && known.since <= since) {
      repos.set(entry.name, { ...old, ...entry, readPushedAt: old.readPushedAt });
      return;
    }
    if (limited) {
      complete = false;
      if (old) repos.set(entry.name, { ...old, ...entry, readPushedAt: old.readPushedAt });
      return;
    }
    try {
      repos.set(entry.name, await readRepo(entry, login, since));
      read++;
    } catch (err) {
      complete = false;
      if (err instanceof RateLimited) limited = true;
      console.warn(`[footprint] ${entry.name}: ${err.message}${old ? " (kept the previous snapshot)" : ""}`);
      // what was read before is still true; it just may not be all of it
      if (old) repos.set(entry.name, { ...old, ...entry, readPushedAt: undefined });
    }
  });

  let contributions = known.contributions;
  if (!limited) {
    try {
      const q = encodeURIComponent(`type:pr author:${login} -user:${login}`);
      contributions = parseContributions(await get(`/search/issues?q=${q}&sort=updated&order=desc&per_page=30`), login);
    } catch (err) {
      complete = false;
      console.warn(`[footprint] pull requests: ${err.message}`);
    }
  }

  const result = {
    login,
    readAt,
    since,
    // in the order GitHub listed them; a deleted repository is simply no longer here
    repos: listed.map((entry) => repos.get(entry.name)).filter(Boolean).map((repo) => trimToYear(repo, since)),
    contributions,
    complete,
  };
  console.log(`[footprint] ${listed.length} public repositories, ${read} read again${complete ? "" : " (incomplete: the rest kept as before)"}`);
  return parseFootprint(result);
}
