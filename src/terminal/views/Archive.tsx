import Prose from "@/components/Prose";
import { adjacentBlog, allTaggedEntries } from "@/content/loader";
import type { BlogEntry } from "@/content/types";
import { formatDate, formatDayMonth, formatYear } from "@/lib/date";
import { noteNumber, post, posts, tagCounts } from "../content";
import { Cmd, Depth, Lead, Next, P, Section, Title } from "../present";
import { useBlock } from "../context";
import type { ViewProps } from "../types";
import s from "../terminal.module.css";

/**
 * The old notebook. Its posts keep their URLs (/blog, /blog/:slug, /tags),
 * but nothing in the terminal points here any more: no command name, no
 * suggestion, no search. It is reached by an old link, or not at all.
 */
export const ARCHIVE_INTRO = "Older writing, kept where it was.";

const pad = (n: number) => String(n).padStart(2, "0");

export function ArchiveView() {
  const { depth } = useBlock();
  const years = posts.map((p) => formatYear(p.meta.date)).sort();
  const span = years.length > 1 && years[0] !== years[years.length - 1] ? `${years[0]} – ${years[years.length - 1]}` : years[0];

  return (
    <>
      <Title kicker="archive · unlisted" meta={`${pad(posts.length)} notes · ${span ?? ""}`}>
        The old notebook
      </Title>
      <Lead>
        {ARCHIVE_INTRO} <span className={s.soft}>No longer kept up, still true at the time.</span>
      </Lead>
      <ol className={s.notes}>
        {posts.map(({ slug, meta, readingTime }) => (
          <li key={slug} className={s.note}>
            <span className={s.num} aria-hidden="true">
              {pad(noteNumber(slug))}
            </span>
            <time className={s.noteDate} dateTime={meta.date}>
              <span className="visually-hidden">{formatDate(meta.date)}</span>
              <span aria-hidden="true">
                {formatDayMonth(meta.date)} {formatYear(meta.date)}
              </span>
            </time>
            <div className={s.noteBody}>
              <Cmd to={`/archive ${slug}`} className={s.itemName}>
                {meta.title}
              </Cmd>
              {depth >= 1 && <p className={s.dim}>{meta.description}</p>}
              <Depth min={2}>
                <p className={s.noteTags}>
                  {meta.tags.map((tag) => (
                    <Cmd key={tag} to={`/tags ${tag}`}>
                      #{tag}
                    </Cmd>
                  ))}
                </p>
              </Depth>
            </div>
            <span className={s.itemMeta}>{readingTime}</span>
          </li>
        ))}
      </ol>
      <Next>
        <Cmd chip to="/contraband" />
        <Cmd chip to="/home" />
      </Next>
    </>
  );
}

export function ArticleView({ args, data }: ViewProps) {
  const entry = data as BlogEntry | null | undefined;
  const summary = post(args[0]);
  if (!entry || !summary) {
    return (
      <>
        <Title kicker="archive">No note called “{args.join(" ")}”</Title>
        <P>These are the ones in the notebook:</P>
        <div className={s.chips}>
          {posts.map((p) => (
            <Cmd chip key={p.slug} to={`/archive ${p.slug}`}>
              {p.meta.title}
            </Cmd>
          ))}
        </div>
      </>
    );
  }
  const { meta } = entry;
  const { newer, older } = adjacentBlog(entry.slug);

  return (
    <article className={s.article}>
      <Title
        kicker={
          <>
            <Cmd to="/archive">archive</Cmd> · note {pad(noteNumber(entry.slug))}
          </>
        }
        meta={
          <>
            <time dateTime={meta.date}>{formatDate(meta.date)}</time> · {entry.readingTime}
          </>
        }
      >
        {meta.title}
      </Title>
      <p className={s.standfirst}>{meta.description}</p>
      <Prose html={entry.html} />
      <Depth min={2}>
        <p className={s.noteTags}>
          {meta.tags.map((tag) => (
            <Cmd key={tag} to={`/tags ${tag}`}>
              #{tag}
            </Cmd>
          ))}
        </p>
      </Depth>
      <Next label="more">
        {newer && (
          <Cmd chip to={`/archive ${newer.slug}`}>
            newer: {newer.meta.title}
          </Cmd>
        )}
        {older && (
          <Cmd chip to={`/archive ${older.slug}`}>
            older: {older.meta.title}
          </Cmd>
        )}
        <Cmd chip to="/archive">
          the archive
        </Cmd>
      </Next>
    </article>
  );
}

export function TagsView({ args }: ViewProps) {
  const tag = args[0];
  if (!tag) {
    const counts = tagCounts();
    return (
      <>
        <Title kicker="everything, grouped by topic" meta={`${counts.length} tags`}>
          Tags
        </Title>
        <ul className={s.tagCloud}>
          {counts.map(({ tag: name, count }) => (
            <li key={name}>
              <Cmd to={`/tags ${name}`}>#{name}</Cmd>
              <span className={s.itemMeta}> {count}</span>
            </li>
          ))}
        </ul>
        <Next>
          <Cmd chip to="/contraband" />
        </Next>
      </>
    );
  }

  const tagged = allTaggedEntries().filter((e) => e.tags.includes(tag));
  return (
    <>
      <Title kicker={<Cmd to="/tags">tags</Cmd>} meta={`${tagged.length} ${tagged.length === 1 ? "entry" : "entries"}`}>
        #{tag}
      </Title>
      {tagged.length === 0 ? (
        <P>Nothing is tagged “{tag}”.</P>
      ) : (
        <Section label={`Everything tagged "${tag}"`}>
          <ul className={s.drawers}>
            {tagged.map((entry) => (
              <li key={`${entry.type}-${entry.slug}`} className={s.drawer}>
                <span className={s.num}>{entry.type === "blog" ? "note" : "proj"}</span>
                <Cmd
                  to={entry.type === "blog" ? `/archive ${entry.slug}` : `/contraband ${entry.slug}`}
                  className={s.itemName}
                >
                  {entry.title}
                </Cmd>
                <span className={s.drawerHook} />
                <time className={s.itemMeta} dateTime={entry.date}>
                  {formatYear(entry.date)}
                </time>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Next>
        <Cmd chip to="/tags">
          all tags
        </Cmd>
        <Cmd chip to="/contraband" />
      </Next>
    </>
  );
}
