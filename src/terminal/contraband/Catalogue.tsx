import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { actionsFor } from "@/content/contraband";
import { useGithub } from "@/github/state";
import { useLayoutEffectInBrowser } from "@/skills/hooks";
import { useBlock, useTerminal } from "../context";
import { projects, REPO_NAMES, shortUrl } from "../content";
import { Provenance, ReleaseNotes } from "../views/github";
import { day } from "../views/release-facts";
import type { ViewProps } from "../types";
import { accentOf, arrange, releaseLine, standing, type Piece } from "./arrange";
import { Sample, Shot } from "./Plate";
import { warm } from "./shots";
import { NAME, TAGLINE } from "./words";
import s from "./contraband.module.css";

/*
 * /contraband: a small library of free software, one way in for all of it.
 * An index of every piece on its shelf, and beside it a preview of the one
 * selected: its real screenshots, what it does, where it is, how to get it.
 * Pointing at a row (or tabbing to it) selects it; on a phone the selected
 * row opens in place instead. `/contraband/<slug>` is the same page with that
 * piece selected.
 */

/** How long to rest on a row before the preview changes: a sweep across the list shouldn't flicker it. */
const INTENT_MS = 70;

/** How wide the preview is drawn, so the browser takes the right file. */
const SIZES = "(min-width: 60rem) 56vw, 100vw";

/** A link to a command's page that stays a real link (new tabs work), run in place otherwise. */
function Go({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const { run, hrefFor } = useTerminal();
  const onClick = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    run(to);
  };
  return (
    <a className={className} href={hrefFor(to)} onClick={onClick}>
      {children}
    </a>
  );
}

/** Somewhere else on the internet. The arrow says so. */
function Out({
  href,
  className,
  children,
  label,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  return (
    <a className={className} href={href} target="_blank" rel="noreferrer" aria-label={label}>
      {children}
      <span className={s.arrow} aria-hidden="true">
        ↗
      </span>
    </a>
  );
}

/** Where it is, said once: the row has the version of a released piece, so here it's the date. */
function where(piece: Piece): string | undefined {
  const { shown, shelf } = piece;
  if (!shown) return undefined;
  return shelf === "ready"
    ? `Released ${day(shown.publishedAt)}`
    : `${shown.version}, ${day(shown.publishedAt)}`;
}

/**
 * The selected piece: its screenshots (one at a time, in a frame of one
 * shape), its name, what it does, one way to get it and the quieter ones,
 * then the small print. Its release notes open here, when asked.
 */
function Preview({ piece, eager = false, heading }: { piece: Piece; eager?: boolean; heading: "h2" | "h3" }) {
  const { entry, shown, repo, license } = piece;
  const { meta, shots } = entry;
  const { primary, site, source } = actionsFor(entry);
  const [view, setView] = useState(0);
  const [notes, setNotes] = useState(false);
  const shot = shots[Math.min(view, shots.length - 1)];
  const Name = heading;
  const small = [where(piece), meta.platform, license].filter(Boolean);

  return (
    <div className={s.preview} style={accentOf(entry)}>
      <div className={s.frame} style={{ background: shot?.mat }}>
        {shot ? <Shot key={shot.src} shot={shot} sizes={SIZES} eager={eager} /> : <Sample entry={entry} />}
      </div>
      {shots.length > 1 && (
        <div className={s.views} role="group" aria-label={`${meta.title} screenshots`}>
          {shots.map((each, i) => (
            <button key={each.src} type="button" aria-pressed={i === view} onClick={() => setView(i)}>
              {each.label}
            </button>
          ))}
        </div>
      )}
      <div className={s.about}>
        <Name className={s.name}>{meta.title}</Name>
        <p className={s.description}>{meta.description}</p>
        <p className={s.actions}>
          {primary && (
            <Out className={s.get} href={primary.href} label={`${primary.label}: ${meta.title}`}>
              {primary.label}
            </Out>
          )}
          {source && (
            <Out href={source.href} label={`${meta.title} source code`}>
              Source
            </Out>
          )}
          {shown && repo && (
            <button type="button" aria-expanded={notes} onClick={() => setNotes((open) => !open)}>
              Release notes
            </button>
          )}
          {site && <Out href={site.href}>{shortUrl(site.href)}</Out>}
        </p>
        {small.length > 0 && <p className={s.small}>{small.join(" · ")}</p>}
        {notes && shown && repo && (
          <div className={s.notes}>
            <ReleaseNotes repo={repo} release={shown} lines={10} />
          </div>
        )}
      </div>
    </div>
  );
}

export function ContrabandView({ args }: ViewProps) {
  const { first, block } = useBlock();
  const { hrefFor } = useTerminal();
  const { facts } = useGithub();
  const { shelves, all, initial } = useMemo(() => arrange(projects, facts), [facts]);
  const asked = args[0] ? all.find((p) => p.entry.slug === args[0]) : undefined;
  const [selected, setSelected] = useState(asked?.entry.slug ?? initial?.entry.slug);
  const timer = useRef<number | undefined>(undefined);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const follow = useRef<string | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // on a phone a row opens in place and the one above closes: keep the chosen row in sight
  useLayoutEffectInBrowser(() => {
    const row = follow.current === selected && selected ? rows.current.get(selected) : undefined;
    follow.current = undefined;
    if (row && row.getBoundingClientRect().top < 0) row.scrollIntoView({ block: "start" });
  }, [selected]);

  if (args[0] && !asked) return <NothingCalled name={args.join(" ")} />;
  const piece = all.find((p) => p.entry.slug === selected) ?? all[0];
  if (!piece) return null;

  const select = (slug: string) => {
    window.clearTimeout(timer.current);
    setSelected(slug);
  };
  // a pointer resting on a row (only where there is a pointer and a preview beside the list)
  const rest = (slug: string) => {
    warm(projects.find((p) => p.slug === slug)?.shots[0], SIZES);
    window.clearTimeout(timer.current);
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    timer.current = window.setTimeout(() => setSelected(slug), INTENT_MS);
  };
  const choose = (event: MouseEvent, slug: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    follow.current = slug;
    select(slug);
  };

  const Title = first ? "h1" : "h2";
  const Shelf = first ? "h2" : "h3";
  const Name = first ? "h2" : "h3";

  return (
    <div className={s.catalogue} data-contraband>
      <header className={s.head}>
        <Title className={s.title}>{NAME}</Title>
        <p className={s.tagline}>{TAGLINE}</p>
      </header>

      <div className={s.library}>
        <nav className={s.index} aria-label="The collection">
          {shelves.map((shelf) => (
            <section key={shelf.id} className={s.shelf} aria-labelledby={`shelf-${block.id}-${shelf.id}`}>
              <Shelf id={`shelf-${block.id}-${shelf.id}`} className={s.shelfName}>
                {shelf.label}
              </Shelf>
              <ul className={s.rows}>
                {shelf.pieces.map((each) => {
                  const { slug, meta } = each.entry;
                  const on = each === piece;
                  return (
                    <li
                      key={slug}
                      ref={(el) => {
                        if (el) rows.current.set(slug, el);
                        else rows.current.delete(slug);
                      }}
                      className={s.row}
                      data-on={on || undefined}
                      style={accentOf(each.entry)}
                    >
                      <a
                        className={s.rowLink}
                        href={hrefFor(`/contraband ${slug}`)}
                        aria-current={on || undefined}
                        onClick={(event) => choose(event, slug)}
                        onPointerEnter={() => rest(slug)}
                        onPointerLeave={() => window.clearTimeout(timer.current)}
                        // the keyboard selects as it goes; a tap or a click selects on the click itself
                        onFocus={(event) => event.currentTarget.matches(":focus-visible") && select(slug)}
                      >
                        <span className={s.rowName}>{meta.title}</span>
                        <span className={s.rowStanding} data-rough={each.shelf !== "ready" || undefined}>
                          {standing(each)}
                        </span>
                        <span className={s.rowLine}>{meta.line}</span>
                      </a>
                      {/* on a phone, the selected row opens here; beside the list, the preview has it */}
                      {on && (
                        <div className={s.opened}>
                          <Preview key={slug} piece={each} heading={Name} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <Releases pieces={all} selected={piece.entry.slug} />
        </nav>

        <div className={s.side}>
          <Preview key={piece.entry.slug} piece={piece} eager heading={Name} />
        </div>
      </div>

      <footer className={s.foot}>
        <Provenance repos={REPO_NAMES} seed={block.seed} />
        <Go to="/about" className={s.footLink}>
          Who made these
        </Go>
      </footer>
    </div>
  );
}

/** The latest releases on one quiet line, oldest to newest, each in its piece's colour; the selected one stands up. */
function Releases({ pieces, selected }: { pieces: Piece[]; selected: string }) {
  const marks = releaseLine(pieces);
  if (marks.length < 2) return null;
  const W = 300;
  const x = (a: number) => 4 + a * (W - 8);
  const first = Math.min(...marks.map((m) => m.time));
  const last = Math.max(...marks.map((m) => m.time));
  return (
    <svg className={s.releases} viewBox={`0 0 ${W} 26`} aria-hidden="true">
      <line className={s.releaseAxis} x1="4" x2={W - 4} y1="12" y2="12" />
      {marks.map((m) => {
        const entry = pieces.find((p) => p.entry.slug === m.slug)!.entry;
        const on = m.slug === selected;
        return <line key={m.slug} className={s.releaseTick} data-on={on || undefined} style={accentOf(entry)} x1={x(m.at)} x2={x(m.at)} y1={on ? 2 : 7} y2="16" />;
      })}
      <text x="4" y="24">
        {day(new Date(first).toISOString())}
      </text>
      <text x={W - 4} y="24" textAnchor="end">
        latest release {day(new Date(last).toISOString())}
      </text>
    </svg>
  );
}

export function NothingCalled({ name }: { name: string }) {
  const { first } = useBlock();
  const Title = first ? "h1" : "h2";
  return (
    <div className={s.catalogue} data-contraband>
      <header className={s.head}>
        <Title className={s.title}>Nothing here called “{name}”</Title>
        <p className={s.tagline}>Here's what actually got smuggled in:</p>
      </header>
      <ul className={s.nothing}>
        {projects.map((p) => (
          <li key={p.slug}>
            <Go to={`/contraband ${p.slug}`}>{p.meta.title}</Go>
          </li>
        ))}
      </ul>
    </div>
  );
}
