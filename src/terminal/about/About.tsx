import { useState, type CSSProperties, type ReactNode } from "react";
import summaryJson from "../../../generated/footprint-summary.json";
import { parseSummary, type LatelyItem, type Summary } from "@/github/footprint";
import { useNow } from "@/skills/hooks";
import { site } from "@/site";
import { useBlock, useTerminal } from "../context";
import { projectOf } from "../content";
import { Cmd, Ext } from "../present";
import Portrait, { type Expression } from "./Portrait";
import Fingerprint from "./Fingerprint";
import { ago, agoInWords, dateOf, languagesToSay, nameOf, percent, VERBS } from "./record";
import s from "./about.module.css";

/**
 * /about: a person, and the public evidence. A name and a face; then a year
 * of public commits as a dial and what happened lately, both read from
 * GitHub when the site is built (src/github/footprint.ts); then what the
 * work is made of, and a colophon. Nothing here describes a personality:
 * the record does the talking, and says exactly what it counts.
 */

const RECORD: Summary = parseSummary(summaryJson);

/** What the day job runs on. Said by me, not measured: that code is private. */
const BY_DAY = ["Java", "Spring Boot", "AWS", "Kafka", "Kubernetes"];

const find = (repo: string) => {
  const entry = projectOf(repo);
  return entry ? { slug: entry.slug, title: entry.meta.title } : undefined;
};
const named = (repo: string) => nameOf(repo, RECORD.login || "acltabontabon", site.repo, find);

/**
 * A question put to CrisGPT, said in the middle of a sentence. An inline
 * element rather than a button, so a long one wraps like the words around it.
 */
function Ask({ q, children }: { q: string; children: ReactNode }) {
  const { run } = useTerminal();
  const go = () => run(q);
  return (
    <a
      role="button"
      tabIndex={0}
      className={s.ask}
      onClick={go}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        go();
      }}
    >
      {children}
    </a>
  );
}

/** A, C and T: the initials are the word the page signs off with. */
function Name() {
  return (
    <>
      <b>A</b>lvin <b>C</b>ris <b>T</b>abontabon
    </>
  );
}

/** A repository, linked to its /contraband page when it has one, otherwise to GitHub. */
function Repo({ repo, href }: { repo: string; href: string }) {
  const n = named(repo);
  return n.slug ? <Cmd to={`/contraband ${n.slug}`}>{n.name}</Cmd> : <Ext href={href}>{n.name}</Ext>;
}

/** A moment, as an age once the page is alive (the prerender knows no clock) and as a date before. */
function When({ at, now, year }: { at: string; now: number | null; year?: number }) {
  return (
    <time dateTime={at} title={now ? `${dateOf(at, year)} · ${agoInWords(at, now)}` : undefined}>
      {now ? ago(at, now) : dateOf(at, year)}
    </time>
  );
}

const FRESH_MS = 2 * 86_400_000;

/** What the record says most recently: a commit and a release. Only what it says; never "currently". */
function Status({ now }: { now: number | null }) {
  const { latestCommit: commit, latestRelease: release, readAt } = RECORD;
  if (!commit && !release) return null;
  // ages from an old snapshot would say less than they seem to: dates instead
  const fresh = now !== null && readAt !== null && now - Date.parse(readAt) < FRESH_MS;
  const time = (at: string) => (fresh && now ? agoInWords(at, now) : `on ${dateOf(at)}`);
  return (
    <p className={s.status}>
      <span className={s.pip} aria-hidden="true" />
      <span>
        On the public record:{" "}
        {commit && (
          <>
            a commit to <Repo repo={commit.repo} href={`https://github.com/${commit.repo}`} /> {time(commit.at)}
          </>
        )}
        {commit && release && "; "}
        {release && (
          <>
            <Repo repo={release.repo} href={release.url} /> <span className={s.num}>{release.version}</span> released {time(release.at)}
          </>
        )}
        .
      </span>
    </p>
  );
}

function noteFor(item: LatelyItem): ReactNode {
  const project = projectOf(item.repo);
  const about = project?.meta.hook ?? item.note;
  if (item.kind === "updated") {
    return (
      <>
        <span className={s.num}>{item.commits}</span> {item.commits === 1 ? "commit" : "commits"} in the last 30 days
      </>
    );
  }
  if (item.kind === "contributed") return `${item.note ?? "A pull request"}${item.open ? " · still open" : " · merged"}`;
  return `${about ?? ""}${item.archived ? " · since archived" : ""}` || null;
}

function Lately({ now, hold, Sub }: { now: number | null; hold: (repo: string | null) => void; Sub: "h2" | "h3" }) {
  const year = RECORD.readAt ? new Date(Date.parse(RECORD.readAt) + 8 * 3_600_000).getUTCFullYear() : undefined;
  return (
    <section className={s.lately} aria-labelledby="about-lately">
      <Sub id="about-lately" className={s.label}>
        Lately
        {RECORD.readAt && (
          <span>
            public GitHub, as of {dateOf(RECORD.readAt)}
            {RECORD.state === "partial" ? " (not all of it could be read)" : ""}
          </span>
        )}
      </Sub>
      {RECORD.lately.length === 0 ? (
        <p className={s.quiet}>Nothing public in the last few months.</p>
      ) : (
        <ol className={s.log}>
          {RECORD.lately.map((item) => {
            const n = named(item.repo);
            const verb = item.kind === "contributed" && item.open ? "Proposed to" : VERBS[item.kind];
            const note = noteFor(item);
            return (
              <li
                key={`${item.kind}-${item.repo}`}
                onPointerEnter={() => hold(item.repo)}
                onPointerLeave={() => hold(null)}
                onFocus={() => hold(item.repo)}
                onBlur={() => hold(null)}
              >
                <When at={item.at} now={now} year={year} />
                <span className={s.verb}>{verb}</span>
                <span className={s.what}>
                  <span className={s.thing} data-verb={verb}>
                    {n.slug ? <Cmd to={`/contraband ${n.slug}`}>{n.name}</Cmd> : <Ext href={item.url}>{n.name}</Ext>}
                    {item.version && <span className={s.num}> {item.version}</span>}
                  </span>
                  {note && <span className={s.note}>{note}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <p className={s.aside}>
        Only what's public on GitHub; the day job isn't. Everything released is in <Cmd to="/contraband">/contraband</Cmd>.
      </p>
    </section>
  );
}

/** "Python, HTML and Astro". */
const listed = (names: string[]) =>
  names.length > 4
    ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`
    : names.length < 2
      ? names.join("")
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

function Languages() {
  const { shown, other } = languagesToSay(RECORD.languages, 6);
  const top = Math.max(...shown.map((l) => l.share), other?.share ?? 0, 0.0001);
  if (shown.length === 0) return <p className={s.quiet}>No public code this year to measure.</p>;
  return (
    <>
      <ul className={s.langs}>
        {shown.map((l) => (
          <li key={l.name}>
            <span>{l.name}</span>
            <i style={{ "--w": l.share / top } as CSSProperties} aria-hidden="true" />
            <b className={s.num}>{percent(l.share)}</b>
          </li>
        ))}
        {other && (
          <li className={s.other}>
            <span>other</span>
            <i style={{ "--w": other.share / top } as CSSProperties} aria-hidden="true" />
            <b className={s.num}>{percent(other.share)}</b>
          </li>
        )}
      </ul>
      <p className={s.fineprint}>
        Share of the code in the {RECORD.activeRepos} public repositories I committed to this year, in bytes, as GitHub counts it
        {other ? `; other is ${listed(other.names)}` : ""}. Bytes, not expertise.
      </p>
    </>
  );
}

export function AboutView() {
  const { mood, prefs } = useTerminal();
  const { first } = useBlock();
  const expression: Expression = mood !== "neutral" ? mood : prefs.effort === "forbidden" ? "wide" : "neutral";
  const now = useNow(60_000);
  const [held, setHeld] = useState<string | null>(null);
  const Heading = first ? "h1" : "h2";
  const Sub = first ? "h2" : "h3";
  const known = RECORD.state !== "none";

  return (
    <div className={s.about} data-about>
      {/* one grid: who, then the two figures side by side (a face, a year), then what happened lately */}
      <div className={s.top} data-known={known || undefined}>
        <Heading className={s.name}>
          <Name />
        </Heading>
        <p className={s.lede}>
          Backend engineer in the Philippines. An Asian man who codes to eat <Ask q="why noodles?">noodles</Ask>.
        </p>
        {known && <Status now={now} />}
        <hr className={s.rule} />
        <figure className={s.face}>
          <Portrait expression={expression} />
          <figcaption className={s.caption}>
            <span className={s.when}>fig. 1</span> The face, in dots.
          </figcaption>
        </figure>
        {known ? (
          <>
            <Fingerprint summary={RECORD} held={held} name={(repo: string) => named(repo).name} />
            <Lately now={now} hold={setHeld} Sub={Sub} />
          </>
        ) : (
          <p className={`${s.lately} ${s.quiet}`}>
            The public record couldn't be read when this page was built. It's all on <Ext href={site.social.github}>GitHub</Ext> anyway.
          </p>
        )}
      </div>

      <dl className={s.ledger}>
        <div>
          <dt>By day</dt>
          <dd>
            <p className={s.work}>
              {BY_DAY.map((tech, i) => (
                <span key={tech}>
                  {i > 0 && <span className={s.sep}> · </span>}
                  {tech}
                </span>
              ))}
            </p>
            <p className={s.fineprint}>What the day job runs on. That code is private, so none of it is counted here.</p>
          </dd>
        </div>
        {known && (
          <div>
            <dt>After hours</dt>
            <dd>
              <Languages />
            </dd>
          </div>
        )}
        <div>
          <dt>Outside production</dt>
          <dd>
            <p>Games, podcasts, one more Reddit thread. And noodles.</p>
          </dd>
        </div>
      </dl>

      <footer className={s.colophon}>
        <div className={s.place}>
          <p>
            aclt.dev is a small corner of the internet for the things I make after hours. <Ask q="what is aclt.dev?">CrisGPT</Ask>, the thing
            answering you, isn't a language model: it looks things up on this site, and says so when they aren't here.
          </p>
          <details className={s.fine}>
            <summary>How it works</summary>
            <p>
              Nothing is generated. What you type is matched against this site's own content by hand-written rules. The coping mechanisms run
              in your browser and keep little more than your preferences (<Cmd to="/privacy">what it keeps</Cmd>).
            </p>
            <p>
              The record on this page is read from GitHub's public API when the site is built, never from your browser
              {RECORD.readAt ? `; this copy on ${dateOf(RECORD.readAt)}` : ""}. It counts public repositories I own (forks left out),
              commits GitHub attributes to me on their default branches (merges left out), and published, version-tagged releases. Times are
              Philippine time; the year is the twelve months to the day it was read. Nothing is estimated: what couldn't be read is left out,
              never counted as zero.
            </p>
          </details>
          <p className={s.reach}>
            Say hello: <Cmd to="/contact">email</Cmd> works best. Or <Ext href={site.social.github}>GitHub</Ext>.
          </p>
        </div>
        <p className={s.sign}>
          Think it through. Then <em>act.</em>
        </p>
      </footer>
    </div>
  );
}

