import type { MouseEvent, ReactNode } from "react";
import { useBlock, useTerminal } from "./context";
import { pick } from "./lib/seed";
import type { Topic } from "./types";
import s from "./terminal.module.css";

/**
 * Shows its children from a given effort depth. `tech` marks technical
 * detail, which the Architect model surfaces one level earlier.
 */
export function Depth({
  min = 0,
  max = 3,
  tech = false,
  children,
}: {
  min?: number;
  max?: number;
  tech?: boolean;
  children: ReactNode;
}) {
  const { depth, model } = useBlock();
  const from = tech && model.techFirst ? Math.max(0, min - 1) : min;
  return depth >= from && depth <= max ? <>{children}</> : null;
}

/** A command the visitor can run by clicking. A real link when it owns a URL. */
export function Cmd({
  to,
  children,
  chip = false,
  className,
  label,
}: {
  to: string;
  children?: ReactNode;
  chip?: boolean;
  className?: string;
  label?: string;
}) {
  const { run, hrefFor } = useTerminal();
  const href = hrefFor(to);
  const cls = [chip ? s.chip : s.cmd, className].filter(Boolean).join(" ");
  const onClick = (event: MouseEvent) => {
    // let the browser handle new-tab clicks on real links
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    run(to);
  };
  const body = children ?? to;
  return href ? (
    <a className={cls} href={href} onClick={onClick} aria-label={label}>
      {body}
    </a>
  ) : (
    <button type="button" className={cls} onClick={onClick} aria-label={label}>
      {body}
    </button>
  );
}

export function Ext({ href, children, chip = false }: { href: string; children: ReactNode; chip?: boolean }) {
  const external = /^https?:/.test(href);
  return (
    <a
      className={chip ? s.chip : s.ext}
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {children}
      {external && (
        <span className={s.arrow} aria-hidden="true">
          ↗
        </span>
      )}
    </a>
  );
}

/** The response's heading: h1 on the block the page was rendered with. */
export function Title({ children, kicker, meta }: { children: ReactNode; kicker?: ReactNode; meta?: ReactNode }) {
  const { first } = useBlock();
  const Tag = first ? "h1" : "h2";
  return (
    <header className={s.title}>
      {kicker && <p className={s.kicker}>{kicker}</p>}
      <div className={s.titleRow}>
        <Tag className={s.heading}>{children}</Tag>
        {meta && <p className={s.titleMeta}>{meta}</p>}
      </div>
    </header>
  );
}

export function Section({ label, children, meta }: { label: string; children: ReactNode; meta?: ReactNode }) {
  const { first } = useBlock();
  const Tag = first ? "h2" : "h3";
  return (
    <section className={s.section}>
      <div className={s.sectionHead}>
        <Tag className={s.sectionLabel}>{label}</Tag>
        {meta && <span className={s.sectionMeta}>{meta}</span>}
      </div>
      {children}
    </section>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className={s.lead}>{children}</p>;
}

export function P({ children, dim = false }: { children: ReactNode; dim?: boolean }) {
  return <p className={dim ? s.dim : s.p}>{children}</p>;
}

export interface Row {
  k: string;
  v: ReactNode;
  /** Minimum depth; technical rows get the Architect's head start. */
  min?: number;
  tech?: boolean;
}

/** Aligned key/value rows: the terminal's answer to a spec table. */
export function KV({ rows }: { rows: (Row | false | undefined | null | "" | 0)[] }) {
  const { depth, model } = useBlock();
  const visible = (rows.filter(Boolean) as Row[]).filter((row) => {
    const from = row.tech && model.techFirst ? Math.max(0, (row.min ?? 0) - 1) : (row.min ?? 0);
    return depth >= from;
  });
  if (model.techFirst) visible.sort((a, b) => Number(Boolean(b.tech)) - Number(Boolean(a.tech)));
  if (visible.length === 0) return null;
  return (
    <dl className={s.kv}>
      {visible.map((row) => (
        <div key={row.k} className={s.kvRow}>
          <dt>{row.k}</dt>
          <dd>{row.v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Quote({ children, by }: { children: ReactNode; by?: ReactNode }) {
  return (
    <blockquote className={s.quote}>
      <p>{children}</p>
      {by && <footer>{by}</footer>}
    </blockquote>
  );
}

/** Suggested next commands under a response. */
export function Next({ children, label = "next" }: { children: ReactNode; label?: string }) {
  return (
    <nav className={s.next} aria-label="Suggested next commands">
      <span className={s.nextLabel} aria-hidden="true">
        {label}
      </span>
      <div className={s.chips}>{children}</div>
    </nav>
  );
}

const FORBIDDEN_ASIDES = [
  "You are still reading. The broth has noticed.",
  "This aside was not written by anyone. It was already here.",
  "The noodles have reviewed this answer and requested changes.",
  "None of this is in production. All of this is in production.",
  "The architecture diagram would like a word. It has several.",
];

/**
 * The model's commentary in the margin. Whether one appears depends on the
 * model and the effort; what it says is flavour, kept visibly apart from the
 * content so it can never be read as a fact about anyone.
 */
export function Aside({ topic = "general", salt = 0 }: { topic?: Topic; salt?: number }) {
  const { block, depth, model, effort } = useBlock();
  const forbidden = effort.id === "forbidden";
  if (!forbidden && depth < model.asideFrom) return null;
  // silence is part of it: a remark lands better when not every answer has one
  if (!forbidden && depth < 3 && (block.seed + salt) % 5 >= 3) return null;
  const pool = forbidden ? FORBIDDEN_ASIDES : (model.asides[topic] ?? model.asides.general);
  if (pool.length === 0) return null;
  const text = pick(pool, block.seed + salt * 7919 + 13);
  return (
    <p className={s.aside}>
      <span className={s.asideLabel}>{forbidden ? "broth" : model.asideLabel}</span>
      <span>{text}</span>
    </p>
  );
}

/** A horizontal rule drawn with the font's own box characters. */
export function Rule() {
  return <hr className={s.rule} />;
}
