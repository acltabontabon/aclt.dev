import { lazy, Suspense } from "react";
import { repoKey, type Release } from "@/github/facts";
import { useGithub } from "@/github/state";
import { ago, day } from "./release-facts";
import { FRESH_FOR } from "@/github/sync";
import { useNow } from "@/skills/hooks";
import { ARRIVED_LINES, SYNC_LINES } from "../flavor/runtime";
import s from "../terminal.module.css";

/** "2.0.0" with what kind of release it is. A preview always says so. */
export function Version({ release, plain = false }: { release: Release; plain?: boolean }) {
  return (
    <span className={s.version} data-preview={release.prerelease || undefined}>
      {release.version}
      {!plain && <span className={s.versionKind}>{release.prerelease ? " preview" : " stable"}</span>}
    </span>
  );
}

/**
 * Where the facts on screen came from, and how old they are. Only says that
 * GitHub is being asked while a request is actually in flight.
 */
export function Provenance({ repos, seed = 0 }: { repos: string[]; seed?: number }) {
  const { facts, syncing, failed, arrived } = useGithub();
  const now = useNow(60_000);
  const line = seed;
  const checked = repos
    .map((repo) => facts.repos[repoKey(repo)]?.checkedAt)
    .filter((at): at is string => Boolean(at))
    .map((at) => Date.parse(at));
  const oldest = checked.length ? Math.min(...checked) : undefined;

  if (syncing) {
    return (
      <p className={s.provenance} data-state="syncing" role="status">
        <span className={s.spinner} aria-hidden="true" />
        {SYNC_LINES[line % SYNC_LINES.length]}
      </p>
    );
  }
  if (oldest === undefined) {
    return (
      <p className={s.provenance} data-state="none">
        {failed ? "GitHub didn't answer, and nothing was known before. The curated part stands on its own." : "No release information yet."}
      </p>
    );
  }
  const stale = now !== null && now - oldest > FRESH_FOR;
  const fresh = arrived.some((key) => repos.some((repo) => repoKey(repo) === key));
  return (
    <p className={s.provenance} data-state={stale ? "stale" : "ok"}>
      <span>via GitHub</span>
      <span aria-hidden="true"> · </span>
      {now === null ? (
        <span>as of {day(new Date(oldest).toISOString())}</span>
      ) : failed && stale ? (
        <span>GitHub didn't answer · last checked {day(new Date(oldest).toISOString())}</span>
      ) : (
        <span>checked {ago(now - oldest)}</span>
      )}
      {fresh && <span className={s.arrived}> · {ARRIVED_LINES[line % ARRIVED_LINES.length]}</span>}
    </p>
  );
}

/** Release notes are only parsed and drawn once someone asks for them. */
const LazyNotes = lazy(() => import("./ReleaseNotes"));

export function ReleaseNotes(props: { repo: string; release: Release; lines?: number }) {
  // its own boundary, so opening the notes never blanks the rest of the answer
  return (
    <Suspense fallback={<p className={s.dim}>Opening the notes…</p>}>
      <LazyNotes {...props} />
    </Suspense>
  );
}
