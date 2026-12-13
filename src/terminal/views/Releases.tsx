import { useState } from "react";
import { latestPreview, latestStable, recentReleases, repoKey } from "@/github/facts";
import { useGithub } from "@/github/state";
import { projectOf, REPO_NAMES, REPOS } from "../content";
import { useBlock } from "../context";
import { Aside, Cmd, Next, Section, Title } from "../present";
import s from "../terminal.module.css";
import { Provenance, ReleaseNotes, Version } from "./github";
import { day } from "./release-facts";

export const RELEASES_INTRO = "What has actually shipped, read from each project's GitHub releases.";

export function ReleasesView() {
  const { facts } = useGithub();
  const { depth, block } = useBlock();
  const [open, setOpen] = useState(false);
  // a busy week on one project shouldn't hide everything else
  const perRepo = [2, 2, 3, 6][depth];
  const seen = new Map<string, number>();
  const recent = recentReleases(facts, REPO_NAMES, { limit: 60 })
    .filter(({ repo }) => {
      const n = (seen.get(repo) ?? 0) + 1;
      seen.set(repo, n);
      return n <= perRepo;
    })
    .slice(0, [5, 8, 12, 16][depth]);
  const top = recentReleases(facts, REPO_NAMES, { stableOnly: true, limit: 1 })[0];
  const topEntry = top && projectOf(top.repo);

  return (
    <>
      <Title kicker="fresh from the kitchen" meta={`${REPOS.length} repositories`}>
        Releases
      </Title>
      <Provenance repos={REPO_NAMES} seed={block.seed} />

      {top && topEntry ? (
        <div className={s.headline}>
          <p className={s.headlineKicker}>latest stable release</p>
          <p className={s.headlineTitle}>
            <Cmd to={`/projects ${topEntry.slug}`} className={s.itemName}>
              {topEntry.meta.title}
            </Cmd>{" "}
            <Version release={top.release} />
          </p>
          <p className={s.dim}>
            {/* the release's own name, unless it only repeats the version */}
            {top.release.title.includes(top.release.version) ? "" : `${top.release.title} · `}
            published {day(top.release.publishedAt)}
          </p>
          <div className={s.chips}>
            <button type="button" className={s.chip} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? "hide the notes" : "what's new"}
            </button>
            <a className={s.chip} href={top.release.url} target="_blank" rel="noreferrer">
              on GitHub<span className={s.arrow} aria-hidden="true">↗</span>
            </a>
          </div>
          {open && <ReleaseNotes repo={top.repo} release={top.release} />}
        </div>
      ) : (
        <p className={s.p}>No stable release on record yet. The projects themselves are still in the Garage.</p>
      )}

      {recent.length > 0 && (
        <Section label="Recently published" meta="stable and preview">
          <ol className={s.releaseList}>
            {recent.map(({ repo, release }) => {
              const entry = projectOf(repo);
              return (
                <li key={`${repo}@${release.tag}`} className={s.release} data-preview={release.prerelease || undefined}>
                  <time className={s.releaseDate} dateTime={release.publishedAt}>
                    {day(release.publishedAt)}
                  </time>
                  <span className={s.releaseDot} aria-hidden="true">
                    {release.prerelease ? "○" : "●"}
                  </span>
                  {entry ? (
                    <Cmd to={`/projects ${entry.slug}`} className={s.itemName}>
                      {entry.meta.title}
                    </Cmd>
                  ) : (
                    <span>{repo}</span>
                  )}
                  <a className={s.releaseVersion} href={release.url} target="_blank" rel="noreferrer">
                    <Version release={release} />
                  </a>
                </li>
              );
            })}
          </ol>
        </Section>
      )}

      {depth >= 1 && (
        <Section label="Every project" meta="newest release of each">
          <ul className={s.drawers}>
            {REPOS.map(({ entry, repo }, index) => {
              const found = facts.repos[repoKey(repo)];
              const stable = found && latestStable(found.releases);
              const preview = found && latestPreview(found.releases);
              return (
                <li key={repo} className={s.drawer}>
                  <span className={s.num} aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <Cmd to={`/projects ${entry.slug}`} className={s.itemName}>
                    {entry.meta.title}
                  </Cmd>
                  <span className={s.drawerHook}>
                    {stable ? <Version release={stable} /> : null}
                    {stable && preview ? <span className={s.dim}> · </span> : null}
                    {preview ? <Version release={preview} /> : null}
                    {!stable && !preview && <span className={s.dim}>no release yet</span>}
                  </span>
                  <a className={s.itemMeta} href={found?.repo?.url ?? entry.meta.github} target="_blank" rel="noreferrer">
                    {found?.repo?.language ? `${found.repo.language} · ` : ""}source ↗
                  </a>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Aside topic="projects" />
      <Next>
        <Cmd chip to="/projects" />
        <Cmd chip to="/now" />
      </Next>
    </>
  );
}
