// Build-time snapshot of what GitHub says about the repositories behind /contraband:
// releases and a few repository facts, written to generated/github.json.
//
// The snapshot is only the first-visit and offline fallback. The browser
// refreshes the same facts from GitHub's public API at most every few hours
// (src/github/provider.tsx), so a new release shows up on the site without a
// rebuild. Both read the API through the same checks (src/github/facts.ts).
//
// Rules:
//   - read-only, public repositories only, only the repositories /contraband names
//   - any failure keeps the previous snapshot for that repository, if there was one
//   - GITHUB_TOKEN (set in CI) only raises the rate limit
//   - GITHUB_SNAPSHOT=off skips the network entirely (e.g. working offline)
import { EMPTY_FACTS, merge, parseFacts, parseReleases, parseRepo, repoKey } from "../src/github/facts.ts";

const API = "https://api.github.com";

async function get(path) {
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "site-build" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`${API}${path}`, { headers, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

/**
 * @param {string[]} repos "owner/name" for each repository /contraband names
 * @param {unknown} previous the last snapshot, kept for anything that can't be read now
 */
export async function snapshot(repos, previous) {
  const before = parseFacts(previous);
  if (process.env.GITHUB_SNAPSHOT === "off" || process.env.GARAGE_RELEASES === "off") {
    console.log("[github] snapshot skipped (GITHUB_SNAPSHOT=off)");
    return before;
  }
  const fresh = { fetchedAt: null, repos: {} };
  for (const name of repos) {
    try {
      const [repo, releases] = await Promise.all([get(`/repos/${name}`), get(`/repos/${name}/releases?per_page=30`)]);
      const facts = parseRepo(repo);
      if (!facts) throw new Error("not a public repository");
      const at = new Date().toISOString();
      fresh.repos[repoKey(name)] = { repo: facts, releases: parseReleases(releases), checkedAt: at, repoCheckedAt: at };
    } catch (err) {
      console.warn(`[github] ${name}: ${err.message}${before.repos[repoKey(name)] ? " (kept the previous snapshot)" : ""}`);
    }
  }
  // only the repositories still in /contraband
  const wanted = new Set(repos.map(repoKey));
  const kept = { ...EMPTY_FACTS, repos: Object.fromEntries(Object.entries(before.repos).filter(([key]) => wanted.has(key))) };
  const facts = merge(kept, fresh);
  console.log(`[github] ${Object.keys(fresh.repos).length}/${repos.length} repositories read`);
  return facts;
}
