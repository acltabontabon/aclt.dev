/**
 * The fingerprint's arithmetic, apart from any drawing: a year of public
 * commits laid out as a dial. The angle is the time of day (midnight at the
 * top, clockwise, like a 24-hour clock), the distance from the centre is the
 * day (a year ago at the inner ring, the day the record was read at the
 * edge), so each day is one ring and the year grows outward like the rings of
 * a tree. Pure and deterministic; fingerprint.ts only draws.
 */
import { DAYS, place, type Footprint } from "@/github/footprint";

export const DAY_MINUTES = 24 * 60;

export interface Dial {
  cx: number;
  cy: number;
  /** The year's first day sits on this ring… */
  inner: number;
  /** …and the last on this one. */
  outer: number;
}

/** A dial in a square box `size` wide. Leaves room around it for the hours. */
export function dialFor(size: number): Dial {
  return { cx: size / 2, cy: size / 2, inner: size * 0.13, outer: size * 0.43 };
}

/** The radius of a day's ring (its middle). */
export function ringOf(dial: Dial, day: number): number {
  return dial.inner + ((dial.outer - dial.inner) * (day + 0.5)) / DAYS;
}

/** The angle of a minute of the day: midnight at the top, clockwise. */
export function angleOf(minute: number): number {
  return -Math.PI / 2 + (2 * Math.PI * minute) / DAY_MINUTES;
}

export function polar(dial: Dial, day: number, minute: number, nudge = 0): { x: number; y: number } {
  const r = ringOf(dial, day) + nudge;
  const a = angleOf(minute);
  return { x: dial.cx + Math.cos(a) * r, y: dial.cy + Math.sin(a) * r };
}

/** Where a point of the box falls on the dial; undefined off the year. */
export function unpolar(dial: Dial, x: number, y: number): { day: number; minute: number } | undefined {
  const dx = x - dial.cx;
  const dy = y - dial.cy;
  const r = Math.hypot(dx, dy);
  const band = (dial.outer - dial.inner) / DAYS;
  if (r < dial.inner - band * 4 || r > dial.outer + band * 12) return undefined;
  const day = Math.max(0, Math.min(DAYS - 1, Math.floor(((r - dial.inner) / (dial.outer - dial.inner)) * DAYS)));
  let a = Math.atan2(dy, dx) + Math.PI / 2;
  if (a < 0) a += Math.PI * 2;
  const minute = Math.floor((a / (Math.PI * 2)) * DAY_MINUTES) % DAY_MINUTES;
  return { day, minute };
}

export interface Points {
  /** Repository names, "owner/name", in the order of the record. */
  repos: string[];
  day: Uint16Array;
  minute: Uint16Array;
  repo: Uint8Array;
  releases: { day: number; minute: number; repo: number; version: string; prerelease: boolean }[];
}

/** Every commit and release of the year as a place on the dial. */
export function pointsOf(fp: Footprint): Points {
  const repos = fp.repos.map((r) => r.name);
  const all: [number, number, number][] = [];
  const releases: Points["releases"] = [];
  fp.repos.forEach((repo, i) => {
    for (const m of repo.commits) {
      const at = place(m, fp.since);
      if (at.day >= 0 && at.day < DAYS) all.push([at.day, at.minute, i]);
    }
    for (const release of repo.releases) {
      const at = place(Math.floor(Date.parse(release.publishedAt) / 60000), fp.since);
      if (at.day >= 0 && at.day < DAYS) releases.push({ ...at, repo: i, version: release.version, prerelease: release.prerelease });
    }
  });
  all.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return {
    repos,
    day: Uint16Array.from(all, (p) => p[0]),
    minute: Uint16Array.from(all, (p) => p[1]),
    repo: Uint8Array.from(all, (p) => Math.min(255, p[2])),
    releases,
  };
}

/** The circular distance between two minutes of the day. */
export function minuteGap(a: number, b: number): number {
  const d = Math.abs(a - b) % DAY_MINUTES;
  return Math.min(d, DAY_MINUTES - d);
}

/**
 * The commit nearest a place on the dial, measured on the page (a ring is
 * thin, so a few days either way are as near as a few minutes), within
 * `reach` pixels. Its index, or -1.
 */
export function nearest(points: Points, dial: Dial, x: number, y: number, reach: number): number {
  let best = -1;
  let bestD = reach * reach;
  for (let i = 0; i < points.day.length; i++) {
    const p = polar(dial, points.day[i], points.minute[i]);
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** How many commits fall on a day, in one repository or all of them. */
export function commitsOn(points: Points, day: number, repo?: number): number {
  let n = 0;
  for (let i = 0; i < points.day.length; i++) if (points.day[i] === day && (repo === undefined || points.repo[i] === repo)) n++;
  return n;
}

/** The first day of each month inside the year, for the dial's month rings. */
export function monthStarts(since: string): { day: number; label: string }[] {
  const out: { day: number; label: string }[] = [];
  for (let day = 0; day < DAYS; day++) {
    const local = new Date(Date.parse(since) + day * 86_400_000 + 8 * 3_600_000);
    if (local.getUTCDate() === 1) out.push({ day, label: local.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }) });
  }
  return out;
}

/** A day of the year as a date, Philippine time: "Sat 11 Oct". */
export function dateOf(day: number, since: string): string {
  const local = new Date(Date.parse(since) + day * 86_400_000 + 8 * 3_600_000);
  return local.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
}

/** A minute of the day as a clock time: "23:40". */
export function clockOf(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}
