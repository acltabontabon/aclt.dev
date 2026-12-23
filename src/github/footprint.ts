/**
 * The public record behind /about: what GitHub's public API says about the
 * repositories I own, read at build time (scripts/footprint.mjs) and never
 * from the browser. Pure functions, shared by the build and the page.
 *
 * Every number on the page has one definition, here:
 *
 *   - a repository is public, owned by me and not a fork;
 *   - a commit is one GitHub attributes to me, on a repository's default
 *     branch, that is not a merge, dated by when it was authored;
 *   - a release is a published, version-tagged GitHub release;
 *   - times are Philippine time (UTC+8, no daylight saving);
 *   - the year is the 365 days up to the day the record was read.
 *
 * Nothing is estimated. What could not be read is missing, and the page says
 * so; it is never zero. Everything from the API is untrusted and checked for
 * type, length and shape; anything odd is dropped rather than repaired.
 *
 * No imports, and only syntax Node can strip, so the build script can load
 * this file directly.
 */

export interface FootRelease {
  tag: string;
  version: string;
  url: string;
  publishedAt: string;
  prerelease: boolean;
}

export interface FootRepo {
  /** "owner/name" as GitHub spells it now. */
  name: string;
  url: string;
  description?: string;
  createdAt: string;
  pushedAt?: string;
  archived: boolean;
  /** Bytes per language, as GitHub's Linguist counts them. */
  languages: Record<string, number>;
  /** Releases published inside the year, newest first. */
  releases: FootRelease[];
  /** When each of my commits in the year was authored, in minutes since the Unix epoch, oldest first. */
  commits: number[];
  /** The commit list stopped at the page limit: there are at least this many. */
  truncated: boolean;
  /** The repository's pushedAt when it was last read: if it hasn't moved, nothing new can be there. */
  readPushedAt?: string;
}

/** A pull request of mine on somebody else's public repository. */
export interface Contribution {
  repo: string;
  title: string;
  url: string;
  /** When it was merged, or opened while it is still open. */
  at: string;
  state: "merged" | "open";
}

export interface Footprint {
  login: string;
  /** When the list of repositories was last read; null when it never has been. */
  readAt: string | null;
  /** The first minute of the year the commits are counted from (midnight, Philippine time). */
  since: string;
  repos: FootRepo[];
  contributions: Contribution[];
  /** Every repository that needed reading was read the last time. */
  complete: boolean;
}

export const EMPTY_FOOTPRINT: Footprint = { login: "", readAt: null, since: "1970-01-01T00:00:00.000Z", repos: [], contributions: [], complete: false };

/** Philippine time: UTC+8 all year. */
export const OFFSET_MIN = 8 * 60;
export const DAYS = 365;
const DAY_MIN = 24 * 60;

const REPO_NAME = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const LOGIN = /^[A-Za-z0-9-]{1,39}$/;

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

function text(value: unknown, max: number): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : undefined;
}

function isoDate(value: unknown): string | undefined {
  const s = text(value, 40);
  if (!s || !/^\d{4}-\d{2}-\d{2}T/.test(s) || Number.isNaN(Date.parse(s))) return undefined;
  return new Date(s).toISOString();
}

/** Plain text, one line: no control or direction characters, no surrounding space, at most `max` characters. */
export function plain(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const s = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return undefined;
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}

function githubUrl(value: unknown): string | undefined {
  const s = text(value, 300);
  if (!s) return undefined;
  try {
    const url = new URL(s);
    return url.protocol === "https:" && url.hostname === "github.com" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

const sameLogin = (a: unknown, login: string) => typeof a === "string" && a.toLowerCase() === login.toLowerCase();

// ───────── the year ─────────

/** Midnight (Philippine time) starting the 365-day year that ends on the day of `at`. */
export function yearStart(at: string | number): string {
  const ms = typeof at === "number" ? at : Date.parse(at);
  const local = Math.floor((ms / 60000 + OFFSET_MIN) / DAY_MIN);
  return new Date(((local - (DAYS - 1)) * DAY_MIN - OFFSET_MIN) * 60000).toISOString();
}

/** A minute since the epoch as a day of the year (0 = oldest) and a minute of that day, Philippine time. */
export function place(minute: number, since: string): { day: number; minute: number } {
  const start = Date.parse(since) / 60000;
  const offset = minute - start;
  return { day: Math.floor(offset / DAY_MIN), minute: ((offset % DAY_MIN) + DAY_MIN) % DAY_MIN };
}

/** Day of the week for a day of the year, 0 = Sunday. */
export function weekday(day: number, since: string): number {
  const local = Math.floor((Date.parse(since) / 60000 + OFFSET_MIN) / DAY_MIN) + day;
  // 1 January 1970 was a Thursday
  return (((local + 4) % 7) + 7) % 7;
}

/** Weeknights (before 09:00 or from 18:00, Monday to Friday) and weekends. Nothing else is assumed about a day. */
export function afterHours(day: number, minute: number, since: string): boolean {
  const w = weekday(day, since);
  return w === 0 || w === 6 || minute < 9 * 60 || minute >= 18 * 60;
}

// ───────── reading the API ─────────

export interface ListedRepo {
  name: string;
  url: string;
  description?: string;
  createdAt: string;
  pushedAt?: string;
  archived: boolean;
}

/** GET /users/{login}/repos, checked: public repositories the login owns, forks left out. */
export function parseOwnRepos(json: unknown, login: string): ListedRepo[] {
  if (!Array.isArray(json)) throw new Error("the repository list is not a list");
  const out: ListedRepo[] = [];
  for (const item of json.slice(0, 500)) {
    const r = record(item);
    if (!r || r.private === true || (r.visibility !== undefined && r.visibility !== "public") || r.fork === true) continue;
    if (!sameLogin(record(r.owner)?.login, login)) continue;
    const name = text(r.full_name, 201);
    const url = githubUrl(r.html_url);
    const createdAt = isoDate(r.created_at);
    if (!name || !REPO_NAME.test(name) || !url || !createdAt) continue;
    out.push({ name, url, description: plain(r.description, 140), createdAt, pushedAt: isoDate(r.pushed_at), archived: r.archived === true });
  }
  return out;
}

/**
 * One page of GET /repos/{repo}/commits?author={login}, checked: the minutes
 * my commits were authored, merges and anything GitHub doesn't attribute to
 * me left out.
 */
export function parseCommitPage(json: unknown, login: string): { minutes: number[]; count: number } {
  if (!Array.isArray(json)) throw new Error("the commit list is not a list");
  const minutes: number[] = [];
  for (const item of json) {
    const c = record(item);
    if (!c) continue;
    if (!sameLogin(record(c.author)?.login, login)) continue;
    if (Array.isArray(c.parents) && c.parents.length > 1) continue;
    const at = isoDate(record(record(c.commit)?.author)?.date);
    if (at) minutes.push(Math.floor(Date.parse(at) / 60000));
  }
  return { minutes, count: json.length };
}

/** GET /repos/{repo}/languages, checked. */
export function parseLanguages(json: unknown): Record<string, number> {
  const r = record(json);
  const out: Record<string, number> = {};
  if (!r) return out;
  for (const [name, bytes] of Object.entries(r).slice(0, 60)) {
    if (/^[\w#+.' -]{1,40}$/.test(name) && typeof bytes === "number" && Number.isInteger(bytes) && bytes > 0) out[name] = bytes;
  }
  return out;
}

/** GET /search/issues?q=type:pr author:{login} -user:{login}, checked: merged and open ones only. */
export function parseContributions(json: unknown, login: string): Contribution[] {
  const items = record(json)?.items;
  if (!Array.isArray(items)) throw new Error("the search result has no items");
  const out: Contribution[] = [];
  for (const item of items.slice(0, 50)) {
    const r = record(item);
    if (!r || !sameLogin(record(r.user)?.login, login)) continue;
    const match = /^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)$/.exec(text(r.repository_url, 300) ?? "");
    const repo = match?.[1];
    if (!repo || !REPO_NAME.test(repo) || repo.toLowerCase().startsWith(`${login.toLowerCase()}/`)) continue;
    const title = plain(r.title, 120);
    const url = githubUrl(r.html_url);
    const merged = isoDate(record(r.pull_request)?.merged_at);
    const opened = isoDate(r.created_at);
    if (!title || !url) continue;
    if (merged) out.push({ repo, title, url, at: merged, state: "merged" });
    else if (r.state === "open" && opened) out.push({ repo, title, url, at: opened, state: "open" });
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

// ───────── the stored record ─────────

function parseStoredRelease(value: unknown): FootRelease | undefined {
  const r = record(value);
  const tag = text(r?.tag, 60);
  const version = text(r?.version, 60);
  const url = githubUrl(r?.url);
  const publishedAt = isoDate(r?.publishedAt);
  if (!r || !tag || !version || !url || !publishedAt) return undefined;
  return { tag, version, url, publishedAt, prerelease: r.prerelease === true };
}

function parseStoredRepo(value: unknown): FootRepo | undefined {
  const r = record(value);
  const name = text(r?.name, 201);
  const url = githubUrl(r?.url);
  const createdAt = isoDate(r?.createdAt);
  if (!r || !name || !REPO_NAME.test(name) || !url || !createdAt) return undefined;
  const commits = Array.isArray(r.commits) ? r.commits.filter((m): m is number => typeof m === "number" && Number.isInteger(m) && m > 0).slice(0, 20000) : [];
  return {
    name,
    url,
    description: plain(r.description, 140),
    createdAt,
    pushedAt: isoDate(r.pushedAt),
    archived: r.archived === true,
    languages: parseLanguages(r.languages),
    releases: (Array.isArray(r.releases) ? r.releases : [])
      .slice(0, 200)
      .map(parseStoredRelease)
      .filter((x): x is FootRelease => Boolean(x)),
    commits: commits.sort((a, b) => a - b),
    truncated: r.truncated === true,
    readPushedAt: isoDate(r.readPushedAt),
  };
}

function parseStoredContribution(value: unknown): Contribution | undefined {
  const r = record(value);
  const repo = text(r?.repo, 201);
  const title = plain(r?.title, 120);
  const url = githubUrl(r?.url);
  const at = isoDate(r?.at);
  if (!r || !repo || !REPO_NAME.test(repo) || !title || !url || !at || (r.state !== "merged" && r.state !== "open")) return undefined;
  return { repo, title, url, at, state: r.state };
}

/** A record read back from a snapshot file, checked like everything else. */
export function parseFootprint(json: unknown): Footprint {
  const r = record(json);
  if (!r) return EMPTY_FOOTPRINT;
  const login = text(r.login, 39);
  const since = isoDate(r.since);
  if (!login || !LOGIN.test(login) || !since) return EMPTY_FOOTPRINT;
  return {
    login,
    readAt: isoDate(r.readAt) ?? null,
    since,
    repos: (Array.isArray(r.repos) ? r.repos : [])
      .slice(0, 500)
      .map(parseStoredRepo)
      .filter((x): x is FootRepo => Boolean(x)),
    contributions: (Array.isArray(r.contributions) ? r.contributions : [])
      .slice(0, 50)
      .map(parseStoredContribution)
      .filter((x): x is Contribution => Boolean(x)),
    complete: r.complete === true,
  };
}

/** Keeps only what falls inside the year starting at `since`. */
export function trimToYear(repo: FootRepo, since: string): FootRepo {
  const from = Date.parse(since);
  return {
    ...repo,
    commits: repo.commits.filter((m) => m * 60000 >= from),
    releases: repo.releases.filter((r) => Date.parse(r.publishedAt) >= from),
  };
}

/**
 * The releases /freeshit's own snapshot knows, added to the record. The two are
 * read one after the other, and a rate limit can leave the second one a release
 * behind: the same software must not be two versions on two pages. Keyed by the
 * lowercase "owner/name"; only the year's releases, like the rest of the record.
 */
export function withReleases(fp: Footprint, known: Record<string, FootRelease[]>): Footprint {
  const from = Date.parse(fp.since);
  return {
    ...fp,
    repos: fp.repos.map((repo) => {
      const have = new Set(repo.releases.map((r) => r.tag));
      const missing = (known[repo.name.toLowerCase()] ?? []).filter((r) => !have.has(r.tag) && Date.parse(r.publishedAt) >= from);
      if (!missing.length) return repo;
      const added = missing.map(({ tag, version, url, publishedAt, prerelease }) => ({ tag, version, url, publishedAt, prerelease }));
      return { ...repo, releases: [...repo.releases, ...added].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)) };
    }),
  };
}

// ───────── what the page says ─────────

export type LatelyKind = "released" | "previewed" | "created" | "updated" | "contributed";

export interface LatelyItem {
  kind: LatelyKind;
  /** "owner/name". */
  repo: string;
  at: string;
  url: string;
  /** The repository's own description, or the pull request's title. */
  note?: string;
  version?: string;
  /** Commits in the 30 days before the record was read, for "updated". */
  commits?: number;
  archived?: boolean;
  /** A pull request still open, not yet merged. */
  open?: boolean;
}

export interface LanguageShare {
  name: string;
  bytes: number;
  /** Of all the bytes counted, 0–1. */
  share: number;
  /** How many of the counted repositories have any of it. */
  repos: number;
}

export interface Summary {
  /** "none": the record has never been read. "partial": some of it couldn't be, last time. */
  state: "ok" | "partial" | "none";
  login: string;
  readAt: string | null;
  since: string;
  /** Public repositories I own, forks left out. */
  publicRepos: number;
  commits: number;
  /** Some repository had more commits than were read: the count is a floor. */
  atLeast: boolean;
  /** Repositories with at least one commit in the year. */
  activeRepos: number;
  /** Commits written on weeknights or weekends. */
  afterHours: number;
  /** Commits per hour of the day, Philippine time. */
  hours: number[];
  releases: number;
  stableReleases: number;
  latestCommit?: { repo: string; at: string };
  latestRelease?: { repo: string; version: string; at: string; url: string; prerelease: boolean };
  lately: LatelyItem[];
  /** Languages in the repositories committed to in the year, by bytes, largest first. */
  languages: LanguageShare[];
}

const DAY_MS = 86_400_000;
/** How far back "Lately" looks for a release or a new repository. */
export const LATELY_DAYS = 120;
/** How far back it counts commits for "updated". */
export const UPDATED_DAYS = 30;
export const LATELY_ROWS = 6;

/**
 * What one repository has been up to, as one line: a stable release, then a
 * new repository, then a preview, each only if recent; otherwise, recent
 * commits. One line per repository, so a busy one never crowds out the rest.
 */
function latelyFor(repo: FootRepo, readAt: number): LatelyItem | undefined {
  const recent = (at: string) => readAt - Date.parse(at) <= LATELY_DAYS * DAY_MS;
  const stable = repo.releases.find((r) => !r.prerelease && recent(r.publishedAt));
  const preview = repo.releases.find((r) => r.prerelease && recent(r.publishedAt));
  const base = { repo: repo.name, archived: repo.archived || undefined };
  if (stable) return { ...base, kind: "released", at: stable.publishedAt, url: stable.url, version: stable.version, note: repo.description };
  if (recent(repo.createdAt)) return { ...base, kind: "created", at: repo.createdAt, url: repo.url, note: repo.description };
  if (preview) return { ...base, kind: "previewed", at: preview.publishedAt, url: preview.url, version: preview.version, note: repo.description };
  const fresh = repo.commits.filter((m) => readAt - m * 60000 <= UPDATED_DAYS * DAY_MS);
  if (fresh.length === 0) return undefined;
  return { ...base, kind: "updated", at: new Date(fresh[fresh.length - 1] * 60000).toISOString(), url: repo.url, commits: fresh.length, note: repo.description };
}

/** Languages under this share are pooled as "other" by the page. */
export const SMALL_LANGUAGE = 0.02;

export function summarize(fp: Footprint): Summary {
  const readAt = fp.readAt ? Date.parse(fp.readAt) : NaN;
  const base: Summary = {
    state: "none",
    login: fp.login,
    readAt: fp.readAt,
    since: fp.since,
    publicRepos: 0,
    commits: 0,
    atLeast: false,
    activeRepos: 0,
    afterHours: 0,
    hours: Array.from({ length: 24 }, () => 0),
    releases: 0,
    stableReleases: 0,
    lately: [],
    languages: [],
  };
  if (!fp.readAt || Number.isNaN(readAt)) return base;

  const repos = fp.repos.map((repo) => trimToYear(repo, fp.since));
  let latestCommit: Summary["latestCommit"];
  let latestRelease: Summary["latestRelease"];
  const bytes = new Map<string, { bytes: number; repos: number }>();
  for (const repo of repos) {
    if (repo.commits.length > 0) {
      base.activeRepos++;
      for (const [name, b] of Object.entries(repo.languages)) {
        const entry = bytes.get(name) ?? { bytes: 0, repos: 0 };
        bytes.set(name, { bytes: entry.bytes + b, repos: entry.repos + 1 });
      }
    }
    base.atLeast ||= repo.truncated;
    for (const m of repo.commits) {
      const { day, minute } = place(m, fp.since);
      if (day < 0 || day >= DAYS) continue;
      base.commits++;
      base.hours[Math.floor(minute / 60)]++;
      if (afterHours(day, minute, fp.since)) base.afterHours++;
    }
    const last = repo.commits[repo.commits.length - 1];
    if (last !== undefined && (!latestCommit || last * 60000 > Date.parse(latestCommit.at)))
      latestCommit = { repo: repo.name, at: new Date(last * 60000).toISOString() };
    for (const release of repo.releases) {
      base.releases++;
      if (!release.prerelease) base.stableReleases++;
    }
    const newest = repo.releases.find((r) => !r.prerelease);
    if (newest && (!latestRelease || Date.parse(newest.publishedAt) > Date.parse(latestRelease.at)))
      latestRelease = { repo: repo.name, version: newest.version, at: newest.publishedAt, url: newest.url, prerelease: false };
  }

  // the profile README repository is a GitHub convention, not a project
  const projects = repos.filter((repo) => repo.name.split("/")[1].toLowerCase() !== fp.login.toLowerCase());
  const own = projects
    .map((repo) => latelyFor(repo, readAt))
    .filter((x): x is LatelyItem => Boolean(x))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, LATELY_ROWS);
  const contribution = fp.contributions.find((c) => readAt - Date.parse(c.at) <= DAYS * DAY_MS);
  const lately = contribution
    ? [...own, {
        kind: "contributed" as const,
        repo: contribution.repo,
        at: contribution.at,
        url: contribution.url,
        note: contribution.title,
        open: contribution.state === "open" || undefined,
      }]
    : own;

  const total = [...bytes.values()].reduce((sum, b) => sum + b.bytes, 0);
  const languages = [...bytes.entries()]
    .map(([name, b]) => ({ name, bytes: b.bytes, share: total > 0 ? b.bytes / total : 0, repos: b.repos }))
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));

  return {
    ...base,
    state: fp.complete ? "ok" : "partial",
    publicRepos: fp.repos.length,
    latestCommit,
    latestRelease,
    lately: lately.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    languages,
  };
}

/** A summary read back from the generated file, checked: anything malformed means "none". */
export function parseSummary(json: unknown): Summary {
  const r = record(json);
  const empty = summarize(EMPTY_FOOTPRINT);
  if (!r || (r.state !== "ok" && r.state !== "partial")) return empty;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
  const hours = Array.isArray(r.hours) && r.hours.length === 24 ? r.hours.map(num) : empty.hours;
  const lately = (Array.isArray(r.lately) ? r.lately : []).slice(0, LATELY_ROWS + 1).flatMap((v): LatelyItem[] => {
    const x = record(v);
    const kinds: LatelyKind[] = ["released", "previewed", "created", "updated", "contributed"];
    const kind = kinds.find((k) => k === x?.kind);
    const repo = text(x?.repo, 201);
    const at = isoDate(x?.at);
    const url = githubUrl(x?.url);
    if (!x || !kind || !repo || !REPO_NAME.test(repo) || !at || !url) return [];
    return [
      {
        kind,
        repo,
        at,
        url,
        note: plain(x.note, 140),
        version: text(x.version, 60),
        commits: typeof x.commits === "number" ? num(x.commits) : undefined,
        archived: x.archived === true || undefined,
        open: x.open === true || undefined,
      },
    ];
  });
  const languages = (Array.isArray(r.languages) ? r.languages : []).slice(0, 60).flatMap((v): LanguageShare[] => {
    const x = record(v);
    const name = text(x?.name, 40);
    return x && name ? [{ name, bytes: num(x.bytes), share: Math.min(1, num(x.share)), repos: num(x.repos) }] : [];
  });
  const lc = record(r.latestCommit);
  const lr = record(r.latestRelease);
  const lcAt = isoDate(lc?.at);
  const lrAt = isoDate(lr?.at);
  const lrUrl = githubUrl(lr?.url);
  return {
    state: r.state,
    login: text(r.login, 39) ?? "",
    readAt: isoDate(r.readAt) ?? null,
    since: isoDate(r.since) ?? empty.since,
    publicRepos: num(r.publicRepos),
    commits: num(r.commits),
    atLeast: r.atLeast === true,
    activeRepos: num(r.activeRepos),
    afterHours: num(r.afterHours),
    hours,
    releases: num(r.releases),
    stableReleases: num(r.stableReleases),
    latestCommit: lc && lcAt && text(lc.repo, 201) ? { repo: lc.repo as string, at: lcAt } : undefined,
    latestRelease:
      lr && lrAt && lrUrl && text(lr.repo, 201) && text(lr.version, 60)
        ? { repo: lr.repo as string, version: lr.version as string, at: lrAt, url: lrUrl, prerelease: lr.prerelease === true }
        : undefined,
    lately,
    languages,
  };
}
