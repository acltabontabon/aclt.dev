/**
 * What GitHub says about the projects in the Garage: their latest releases
 * and a few repository facts. Pure functions, shared by the build (which
 * takes a snapshot, see scripts/github.mjs) and the browser (which refreshes
 * it, see ./provider.tsx), so both read the API the same way.
 *
 * Everything that comes from the API is untrusted: every field is checked
 * for type, length and shape before it is kept, and anything odd is dropped
 * rather than repaired. Release notes stay Markdown text; ./notes.tsx renders
 * a safe subset of it.
 *
 * No imports, and only syntax Node can strip, so the build script can load
 * this file directly.
 */

export interface RepoFacts {
  /** "owner/name" as GitHub spells it now. */
  name: string;
  url: string;
  /** SPDX id, e.g. "Apache-2.0". Missing when GitHub can't tell. */
  license?: string;
  language?: string;
  stars: number;
  archived: boolean;
  /** Last push to any branch: activity, not a promise of anything. */
  pushedAt?: string;
}

export interface Release {
  tag: string;
  /** The tag without its "v": "2.0.0", "1.0.0-rc.3". */
  version: string;
  /** The release's own title, or the version when it has none. */
  title: string;
  url: string;
  publishedAt: string;
  /** GitHub's own flag. A preview is never shown as stable. */
  prerelease: boolean;
  /** Markdown, trimmed. Only kept for the newest stable and newest preview. */
  notes?: string;
}

export interface ProjectFacts {
  repo?: RepoFacts;
  /** Published, version-tagged releases, newest first. */
  releases: Release[];
  /** When the releases were last read from GitHub. */
  checkedAt: string;
  /** When the repository facts were (they change slowly, so they are read less often). */
  repoCheckedAt?: string;
}

export interface Facts {
  /** When the oldest of these was read; null when nothing has ever been read. */
  fetchedAt: string | null;
  /** Keyed by lower-case "owner/name". */
  repos: Record<string, ProjectFacts>;
}

export const EMPTY_FACTS: Facts = { fetchedAt: null, repos: {} };

/** How many releases per repository are kept. */
export const KEEP_RELEASES = 6;
/** Longest release notes kept, in characters. */
export const NOTES_LIMIT = 6000;

const VERSION_TAG = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-([0-9A-Za-z.-]{1,40}))?$/;
const REPO_NAME = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

function text(value: unknown, max: number): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : undefined;
}

function isoDate(value: unknown): string | undefined {
  const s = text(value, 40);
  if (!s || !/^\d{4}-\d{2}-\d{2}T/.test(s) || Number.isNaN(Date.parse(s))) return undefined;
  return s;
}

/** Only links that stay on github.com are kept. */
export function githubUrl(value: unknown): string | undefined {
  const s = text(value, 300);
  if (!s) return undefined;
  try {
    const url = new URL(s);
    return url.protocol === "https:" && url.hostname === "github.com" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** "https://github.com/acltabontabon/habi" → "acltabontabon/habi". */
export function repoOf(url: string | undefined): string | undefined {
  const match = /^https:\/\/github\.com\/([^/#?]+)\/([^/#?]+?)(?:\.git)?\/?$/.exec(url ?? "");
  const name = match ? `${match[1]}/${match[2]}` : undefined;
  return name && REPO_NAME.test(name) ? name : undefined;
}

export const repoKey = (name: string) => name.toLowerCase();

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

/** GET /repos/{owner}/{repo}, checked. Private repositories are never kept. */
export function parseRepo(json: unknown): RepoFacts | undefined {
  const r = record(json);
  if (!r || r.private === true) return undefined;
  const name = text(r.full_name, 201);
  const url = githubUrl(r.html_url);
  if (!name || !REPO_NAME.test(name) || !url) return undefined;
  const spdx = text(record(r.license)?.spdx_id, 60);
  const stars = typeof r.stargazers_count === "number" && Number.isInteger(r.stargazers_count) && r.stargazers_count >= 0 ? r.stargazers_count : 0;
  return {
    name,
    url,
    license: spdx && spdx !== "NOASSERTION" && /^[A-Za-z0-9.+-]+$/.test(spdx) ? spdx : undefined,
    language: text(r.language, 40),
    stars,
    archived: r.archived === true,
    pushedAt: isoDate(r.pushed_at),
  };
}

/** Plain text for a title: no control characters, no surrounding space. */
function clean(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
}

/**
 * GET /repos/{owner}/{repo}/releases, checked. Drafts, unpublished releases
 * and tags that are not versions ("updater-channels") are left out. Sorted
 * by when each was published, not by GitHub's own "latest" flag.
 */
export function parseReleases(json: unknown): Release[] {
  if (!Array.isArray(json)) return [];
  const releases: Release[] = [];
  for (const item of json.slice(0, 100)) {
    const r = record(item);
    if (!r || r.draft === true) continue;
    const tag = text(r.tag_name, 60);
    const publishedAt = isoDate(r.published_at);
    const url = githubUrl(r.html_url);
    if (!tag || !publishedAt || !url) continue;
    const match = VERSION_TAG.exec(tag.trim());
    if (!match) continue;
    const version = tag.trim().replace(/^v/, "");
    const title = clean(text(r.name, 200) ?? "") || version;
    const body = typeof r.body === "string" ? r.body : "";
    releases.push({
      tag,
      version,
      title,
      url,
      publishedAt,
      prerelease: r.prerelease === true || Boolean(match[4]),
      notes: body.trim() ? trimNotes(body) : undefined,
    });
  }
  releases.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const stable = releases.find((r) => !r.prerelease);
  const preview = releases.find((r) => r.prerelease);
  return releases.slice(0, KEEP_RELEASES).map((r) => (r === stable || r === preview ? r : { ...r, notes: undefined }));
}

function trimNotes(body: string): string {
  // eslint-disable-next-line no-control-regex
  const plain = body.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
  if (plain.length <= NOTES_LIMIT) return plain;
  const cut = plain.lastIndexOf("\n", NOTES_LIMIT);
  return `${plain.slice(0, cut > NOTES_LIMIT / 2 ? cut : NOTES_LIMIT).trimEnd()}\n\n…`;
}

/** The newest stable release. */
export function latestStable(releases: Release[]): Release | undefined {
  return releases.find((r) => !r.prerelease);
}

/** The newest preview, only when it came out after the newest stable release. */
export function latestPreview(releases: Release[]): Release | undefined {
  const stable = latestStable(releases);
  const preview = releases.find((r) => r.prerelease);
  if (!preview) return undefined;
  return !stable || Date.parse(preview.publishedAt) > Date.parse(stable.publishedAt) ? preview : undefined;
}

export interface Shipped {
  repo: string;
  release: Release;
}

/** Every release across the given repositories, newest first. Archived ones are left out. */
export function recentReleases(facts: Facts, repos: string[], { stableOnly = false, limit = 10 } = {}): Shipped[] {
  const all: Shipped[] = [];
  for (const repo of repos) {
    const entry = facts.repos[repoKey(repo)];
    if (!entry || entry.repo?.archived) continue;
    for (const release of entry.releases) if (!stableOnly || !release.prerelease) all.push({ repo, release });
  }
  return all.sort((a, b) => Date.parse(b.release.publishedAt) - Date.parse(a.release.publishedAt)).slice(0, limit);
}

/** The most recently published stable release across the given repositories. */
export function latestShipped(facts: Facts, repos: string[]): Shipped | undefined {
  return recentReleases(facts, repos, { stableOnly: true, limit: 1 })[0];
}

/**
 * Combines what was known with what was just read: a repository that could
 * not be read keeps its older facts, and nothing older replaces anything newer.
 */
export function merge(older: Facts, newer: Facts): Facts {
  const repos: Record<string, ProjectFacts> = { ...older.repos };
  for (const [key, entry] of Object.entries(newer.repos)) {
    const before = repos[key];
    if (!before || Date.parse(entry.checkedAt) >= Date.parse(before.checkedAt)) repos[key] = entry;
  }
  const times = Object.values(repos).map((entry) => Date.parse(entry.checkedAt));
  return { fetchedAt: times.length ? new Date(Math.min(...times)).toISOString() : null, repos };
}

/** Facts read back from storage or a snapshot file, checked like everything else. */
export function parseFacts(json: unknown): Facts {
  const r = record(json);
  const repos = record(r?.repos);
  if (!r || !repos) return EMPTY_FACTS;
  const out: Record<string, ProjectFacts> = {};
  for (const [key, value] of Object.entries(repos).slice(0, 50)) {
    const entry = record(value);
    const checkedAt = isoDate(entry?.checkedAt);
    if (!entry || !checkedAt || !REPO_NAME.test(key)) continue;
    const repo = entry.repo ? parseStoredRepo(entry.repo) : undefined;
    const releases = Array.isArray(entry.releases) ? parseStoredReleases(entry.releases) : [];
    const repoCheckedAt = repo ? (isoDate(entry.repoCheckedAt) ?? checkedAt) : undefined;
    out[repoKey(key)] = { repo, releases, checkedAt, repoCheckedAt };
  }
  const times = Object.values(out).map((entry) => Date.parse(entry.checkedAt));
  return { fetchedAt: times.length ? new Date(Math.min(...times)).toISOString() : null, repos: out };
}

function parseStoredRepo(value: unknown): RepoFacts | undefined {
  const r = record(value);
  if (!r) return undefined;
  // stored facts use our own field names; map them back through the API checks
  return parseRepo({
    full_name: r.name,
    html_url: r.url,
    license: r.license ? { spdx_id: r.license } : null,
    language: r.language,
    stargazers_count: r.stars,
    archived: r.archived,
    pushed_at: r.pushedAt,
  });
}

function parseStoredReleases(values: unknown[]): Release[] {
  return parseReleases(
    values.map((value) => {
      const r = record(value);
      return r && { tag_name: r.tag, name: r.title, html_url: r.url, published_at: r.publishedAt, prerelease: r.prerelease, body: r.notes };
    }),
  );
}
