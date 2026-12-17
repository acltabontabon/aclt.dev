import { useMemo, type ReactNode } from "react";
import type { Release } from "@/github/facts";
import { excerpt, parseNotes, type Inline, type NoteBlock } from "@/github/notes";
import { useNotes } from "@/github/state";
import s from "../terminal.module.css";
import { day } from "./release-facts";

function Inlines({ parts }: { parts: Inline[] }): ReactNode {
  return parts.map((part, i) => {
    switch (part.t) {
      case "text":
        return <span key={i}>{part.v}</span>;
      case "code":
        return <code key={i}>{part.v}</code>;
      case "strong":
        return (
          <strong key={i}>
            <Inlines parts={part.c} />
          </strong>
        );
      case "em":
        return (
          <em key={i}>
            <Inlines parts={part.c} />
          </em>
        );
      case "link":
        return (
          <a key={i} className={s.ext} href={part.href} target="_blank" rel="noreferrer nofollow">
            <Inlines parts={part.c} />
          </a>
        );
    }
  });
}

function Blocks({ blocks }: { blocks: NoteBlock[] }) {
  return (
    <>
      {blocks.map((block, i) => {
        switch (block.t) {
          case "heading":
            return (
              <p key={i} className={s.notesHeading} data-level={Math.min(block.level, 3)}>
                <Inlines parts={block.c} />
              </p>
            );
          case "p":
            return (
              <p key={i}>
                <Inlines parts={block.c} />
              </p>
            );
          case "quote":
            return (
              <p key={i} className={s.notesQuote}>
                {block.label && <span className={s.notesLabel}>{block.label} </span>}
                <Inlines parts={block.c} />
              </p>
            );
          case "code":
            return (
              <pre key={i} className={s.notesCode}>
                {block.v}
              </pre>
            );
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List key={i} className={s.notesList}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Inlines parts={item} />
                  </li>
                ))}
              </List>
            );
          }
        }
      })}
    </>
  );
}

/**
 * A release's notes, as GitHub has them, cut to a few lines with a link to
 * the rest. Never summarised or reworded.
 */
export default function ReleaseNotes({ repo, release, lines = 14 }: { repo: string; release: Release; lines?: number }) {
  const notes = useNotes(repo, release, true);
  // keyed by the text, not the state object, which is new on every render when the notes came with the release
  const text = notes.state === "ready" ? notes.text : undefined;
  const parsed = useMemo(() => (text === undefined ? undefined : excerpt(parseNotes(text), lines)), [text, lines]);
  return (
    <div className={s.relNotes}>
      <p className={s.notesHead}>
        <span>
          {release.title}
          <span className={s.dim}> · {day(release.publishedAt)}</span>
        </span>
      </p>
      {notes.state === "loading" && <p className={s.dim}>Opening the notes…</p>}
      {notes.state === "none" && <p className={s.dim}>This release has no notes. It speaks for itself, apparently.</p>}
      {notes.state === "failed" && <p className={s.dim}>The notes couldn’t be downloaded. They’re on GitHub.</p>}
      {parsed && <Blocks blocks={parsed.blocks} />}
      <p>
        <a className={s.ext} href={release.url} target="_blank" rel="noreferrer">
          {parsed?.more ? "The rest of the notes, on GitHub" : "This release on GitHub"}
          <span className={s.arrow} aria-hidden="true">
            ↗
          </span>
        </a>
      </p>
    </div>
  );
}

