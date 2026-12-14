import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { actionsFor } from "@/components/garage/actions";
import type { GarageSummary } from "@/content/types";
import { latestPreview, latestStable, repoOf, type Release } from "@/github/facts";
import { factsFor, useGithub } from "@/github/state";
import { statusLabel } from "@/lib/garageStatus";
import { Art } from "../art/Art";
import { MARKS, shotText } from "../art/marks";
import { matchTech, project, projects, REPO_NAMES, shortUrl, stack } from "../content";
import { Aside, Cmd, Depth, Ext, KV, Lead, Next, P, Section, Title } from "../present";
import { useBlock } from "../context";
import type { ViewProps } from "../types";
import s from "../terminal.module.css";
import { Provenance, ReleaseNotes, Version } from "./github";
import { day, useProjectRelease } from "./release-facts";
import { freshness, shelfOf } from "./shelf";

/*
 * /contraband: software you can just take. What each thing does first, then
 * how to get it, then what's new, with the version and the changelog where
 * GitHub has them. Nobody's résumé. (It's all open source and entirely
 * legal; the name is the joke, the page isn't.)
 */

export const CONTRABAND_INTRO = "Software you can just take. Open source, no account, no newsletter, no “book a demo”.";

interface Item {
  entry: GarageSummary;
  stable?: Release;
  preview?: Release;
  license?: string;
}

/** Everything on offer, with what GitHub knows about it, in two piles, freshest first. */
function useShelves(): { ready: Item[]; rough: Item[] } {
  const { facts } = useGithub();
  return useMemo(() => {
    const items = projects.map((entry): Item => {
      const found = factsFor(facts, repoOf(entry.meta.github));
      return {
        entry,
        stable: found && latestStable(found.releases),
        preview: found && latestPreview(found.releases),
        license: found?.repo?.license ?? undefined,
      };
    });
    const sorted = items.sort((a, b) => freshness(b.entry, b.stable, b.preview) - freshness(a.entry, a.stable, a.preview));
    return {
      ready: sorted.filter((item) => shelfOf(item.entry, item.stable) === "ready"),
      rough: sorted.filter((item) => shelfOf(item.entry, item.stable) === "rough"),
    };
  }, [facts]);
}

/**
 * The newest release as GitHub has it (the stable one on the ready shelf, the
 * preview on the rough one), or the curated status when there is none. Never
 * a version typed by hand.
 */
function ReleaseMeta({ item, rough }: { item: Item; rough?: boolean }) {
  const { entry, stable, preview } = item;
  const shown = rough ? (preview ?? stable) : (stable ?? preview);
  const status = entry.meta.status && statusLabel[entry.meta.status].toLowerCase();
  if (!shown) return status ? <span className={s.itemMeta}>{status}</span> : null;
  return (
    <a className={s.itemMeta} href={shown.url} target="_blank" rel="noreferrer" aria-label={`${entry.meta.title} ${shown.version} on GitHub, ${day(shown.publishedAt)}`}>
      <Version release={shown} plain /> · {day(shown.publishedAt)}
    </a>
  );
}

/**
 * A screenshot. It is drawn in characters first, and the real image develops
 * over them once it has loaded, so the artwork is also the loading state.
 * `plain` keeps it as characters (Instant effort has no time for JPEGs).
 */
function Shot({ entry, plain = false, eager = false }: { entry: GarageSummary; plain?: boolean; eager?: boolean }) {
  const { meta, screenshotSize, ascii } = entry;
  const img = useRef<HTMLImageElement>(null);
  // "ready" is the no-JS default: the image simply paints over the characters.
  const [state, setState] = useState<"ready" | "loading" | "loaded">("ready");

  useEffect(() => {
    if (img.current && !img.current.complete) setState("loading");
  }, []);

  if (!meta.screenshot || !screenshotSize) return null;
  const style = {
    aspectRatio: `${screenshotSize.width} / ${screenshotSize.height}`,
    "--cols": ascii?.[0]?.length ?? 80,
    "--rows": ascii?.length ?? 1,
    "--accent-project": meta.accentDark ?? "var(--accent)",
  } as CSSProperties;

  return (
    <figure className={s.shot} style={style} data-state={state} data-plain={plain || undefined}>
      {ascii && (
        <pre className={s.shotAscii} aria-hidden="true">
          {shotText(ascii)}
        </pre>
      )}
      {!plain && (
        <img
          ref={img}
          src={meta.screenshot}
          alt={`${meta.title} screenshot`}
          width={screenshotSize.width}
          height={screenshotSize.height}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setState((current) => (current === "loading" ? "loaded" : current))}
        />
      )}
      {plain && <figcaption className="visually-hidden">{meta.title} screenshot, rendered as characters</figcaption>}
    </figure>
  );
}

/** How to get it: the thing itself, and its source when that's somewhere else. */
function Links({ entry }: { entry: GarageSummary }) {
  const { primary, source } = actionsFor(entry);
  return (
    <>
      {primary?.external && (
        <Ext chip href={primary.href}>
          {primary.label}
        </Ext>
      )}
      {source && (
        <Ext chip href={source.href}>
          source
        </Ext>
      )}
    </>
  );
}

function Featured({ item, eager, rough }: { item: Item; eager: boolean; rough?: boolean }) {
  const { entry, license } = item;
  const { meta, slug } = entry;
  const { depth } = useBlock();
  return (
    <li className={s.feature}>
      <div className={s.featureShot}>
        <Cmd to={`/contraband ${slug}`} className={s.shotLink} label={`More about ${meta.title}`}>
          <Shot entry={entry} eager={eager} plain={depth === 0} />
        </Cmd>
      </div>
      <div className={s.featureBody}>
        <div className={s.itemHead}>
          <Cmd to={`/contraband ${slug}`} className={s.itemName}>
            {meta.title}
          </Cmd>
          <ReleaseMeta item={item} rough={rough} />
        </div>
        <p className={s.hook}>{meta.description}</p>
        {meta.hook && <p className={s.dim}>{meta.hook}</p>}
        <Depth min={2} tech>
          <p className={s.tech}>
            {meta.tech.join(" · ")}
            {license && ` · ${license}`}
          </p>
        </Depth>
        <div className={s.chips}>
          <Links entry={entry} />
          <Cmd chip to={`/contraband ${slug}`}>
            what's new
          </Cmd>
        </div>
      </div>
    </li>
  );
}

function Row({ item, index, rough }: { item: Item; index: number; rough?: boolean }) {
  const { meta, slug } = item.entry;
  return (
    <li className={s.drawer}>
      <span className={s.num} aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
      <Cmd to={`/contraband ${slug}`} className={s.itemName}>
        {meta.title}
      </Cmd>
      <span className={s.drawerHook}>{meta.hook ?? meta.description}</span>
      <ReleaseMeta item={item} rough={rough} />
      <Depth min={2} tech>
        <span className={s.drawerTech}>{meta.tech.join(" · ")}</span>
      </Depth>
    </li>
  );
}

function Pile({ items, rough }: { items: Item[]; rough?: boolean }) {
  const { depth } = useBlock();
  // the big picture only where there's a picture to show, and the time to look at it
  const big = depth >= 1 ? items.filter((item) => item.entry.meta.screenshot) : [];
  const small = items.filter((item) => !big.includes(item));
  return (
    <>
      {big.length > 0 && (
        <ol className={s.features}>
          {big.map((item, i) => (
            <Featured key={item.entry.slug} item={item} eager={i === 0 && !rough} rough={rough} />
          ))}
        </ol>
      )}
      {small.length > 0 && (
        <ul className={s.drawers}>
          {small.map((item, i) => (
            <Row key={item.entry.slug} item={item} index={big.length + i} rough={rough} />
          ))}
        </ul>
      )}
    </>
  );
}

export function ContrabandView() {
  const { block } = useBlock();
  const { ready, rough } = useShelves();

  return (
    <>
      <Title kicker="free, open source, technically legal" meta={`${projects.length} items · $0 · no questions asked`}>
        Contraband
      </Title>
      <Lead>
        {CONTRABAND_INTRO}
        <Depth min={1}>
          {" "}
          <span className={s.soft}>Nobody's checking your bags. Take what's useful.</span>
        </Depth>
      </Lead>

      <Section label="Ready when you are" meta="freshest first">
        <Pile items={ready} />
      </Section>
      {rough.length > 0 && (
        <Section label="Rough edges" meta="previews, alphas, works in progress">
          <Pile items={rough} rough />
        </Section>
      )}
      <Provenance repos={REPO_NAMES} seed={block.seed} />

      <Aside topic="projects" />
      <Next>
        {ready.slice(0, 3).map(({ entry }) => (
          <Cmd chip key={entry.slug} to={`/contraband ${entry.slug}`}>
            {entry.meta.title}
          </Cmd>
        ))}
        <Cmd chip to="/releases">
          every release
        </Cmd>
        <Cmd chip to="/coping" />
      </Next>
    </>
  );
}

function nextProject(slug: string): GarageSummary {
  const i = projects.findIndex((p) => p.slug === slug);
  return projects[(i + 1) % projects.length];
}

/** The last few releases, newest first: a changelog in one line each. */
function ReleaseTimeline({ releases }: { releases: Release[] }) {
  return (
    <ol className={s.releaseList}>
      {releases.map((release) => (
        <li key={release.tag} className={s.release} data-preview={release.prerelease || undefined}>
          <time className={s.releaseDate} dateTime={release.publishedAt}>
            {day(release.publishedAt)}
          </time>
          <span className={s.releaseDot} aria-hidden="true">
            {release.prerelease ? "○" : "●"}
          </span>
          <a className={s.releaseVersion} href={release.url} target="_blank" rel="noreferrer">
            <Version release={release} />
          </a>
        </li>
      ))}
    </ol>
  );
}

export function ContrabandItemView({ args }: ViewProps) {
  const { depth, block } = useBlock();
  const entry = project(args[0]);
  const github = useProjectRelease(entry);
  const [notes, setNotes] = useState(false);
  if (!entry) return <NothingCalled name={args.join(" ")} />;
  const { meta, slug } = entry;
  const source = meta.sourceUrl ?? github.facts?.repo?.url ?? meta.github;
  const mark = MARKS[slug];
  const upNext = nextProject(slug);
  const { stable, preview, facts, repo } = github;
  const shown = stable ?? preview;
  const license = facts?.repo?.license;
  const language = facts?.repo?.language;

  return (
    <div className={s.project} style={{ "--accent-project": meta.accentDark ?? "var(--accent)" } as CSSProperties}>
      <div className={s.projectHead}>
        <Title kicker={<Cmd to="/contraband">contraband</Cmd>}>{meta.title}</Title>
        {mark && depth >= 1 && <Art className={s.mark} lines={mark} />}
      </div>
      <p className={s.projectHook}>{meta.description}</p>

      <div className={s.chips}>
        <Links entry={entry} />
        {shown && repo && (
          <button type="button" className={s.chip} aria-expanded={notes} onClick={() => setNotes((v) => !v)}>
            {notes ? "hide the notes" : "what's new"}
          </button>
        )}
      </div>
      {notes && shown && repo && <ReleaseNotes repo={repo} release={shown} />}

      <Shot entry={entry} plain={depth === 0} eager />

      {meta.hook && <Lead>{meta.hook}</Lead>}

      <KV
        rows={[
          shown && {
            k: stable ? "latest" : "latest preview",
            v: (
              <>
                <a className={s.ext} href={shown.url} target="_blank" rel="noreferrer">
                  <Version release={shown} />
                </a>
                <span className={s.dim}> · {day(shown.publishedAt)}</span>
              </>
            ),
          },
          stable && preview && {
            k: "coming up",
            v: (
              <>
                <a className={s.ext} href={preview.url} target="_blank" rel="noreferrer">
                  <Version release={preview} />
                </a>
                <span className={s.dim}> · {day(preview.publishedAt)}</span>
              </>
            ),
            min: 1,
          },
          !shown && meta.status && { k: "status", v: statusLabel[meta.status] },
          { k: "costs", v: license ? `nothing (${license})` : "nothing" },
          { k: "made of", v: meta.tech.join(" · "), min: 1, tech: true },
          language && { k: "mostly", v: language, min: 2, tech: true },
          facts?.repo?.pushedAt && { k: "last push", v: day(facts.repo.pushedAt), min: 2, tech: true },
          facts?.repo && facts.repo.stars >= 5 && { k: "stars", v: String(facts.repo.stars), min: 3 },
          source && { k: "source", v: <Ext href={source}>{shortUrl(source)}</Ext>, min: 1, tech: true },
          meta.liveUrl && { k: "site", v: <Ext href={meta.liveUrl}>{shortUrl(meta.liveUrl)}</Ext>, min: 1 },
        ]}
      />
      {repo && <Provenance repos={[repo]} seed={block.seed} />}

      {facts && facts.releases.length > 1 && (
        <Depth min={1}>
          <Section label="Changelog" meta="from GitHub">
            <ReleaseTimeline releases={facts.releases.slice(0, depth >= 3 ? 8 : depth >= 2 ? 6 : 4)} />
          </Section>
        </Depth>
      )}

      <Aside topic="projects" />
      <Next>
        <Cmd chip to={`how does ${meta.title} work?`}>
          how does it work?
        </Cmd>
        <Cmd chip to={`/contraband ${upNext.slug}`}>
          next: {upNext.meta.title}
        </Cmd>
        <Cmd chip to="/contraband">
          the rest of the haul
        </Cmd>
      </Next>
    </div>
  );
}

function NothingCalled({ name }: { name: string }) {
  return (
    <>
      <Title kicker="contraband">Nothing here called “{name}”</Title>
      <P>Here's what actually got smuggled in:</P>
      <div className={s.chips}>
        {projects.map((p) => (
          <Cmd chip key={p.slug} to={`/contraband ${p.slug}`}>
            {p.meta.title}
          </Cmd>
        ))}
      </div>
    </>
  );
}

/**
 * "How does it work?" This place holds a description, a stack and links, not
 * a design document, so this says what is on file and points to the rest.
 */
export function HowView({ args }: ViewProps) {
  const entry = project(args[0]);
  if (!entry) return <NothingCalled name={args.join(" ")} />;
  const { meta } = entry;
  const { primary, source } = actionsFor(entry);
  const uses = stack();
  return (
    <>
      <Title kicker="how it works, as far as this place knows">{meta.title}</Title>
      <Lead>{meta.description}</Lead>
      <Section label="Built with">
        <ul className={s.plainList}>
          {meta.tech.map((tech) => {
            const others = uses.find((u) => u.name === tech)?.projects.filter((p) => p.slug !== entry.slug) ?? [];
            return (
              <li key={tech}>
                <span className={s.strong}>{tech}</span>
                <Depth min={1}>
                  {others.length > 0 && (
                    <span className={s.dim}>
                      {" "}
                      also in{" "}
                      {others.map((p, i) => (
                        <span key={p.slug}>
                          {i > 0 && ", "}
                          <Cmd to={`/contraband ${p.slug}`}>{p.meta.title}</Cmd>
                        </span>
                      ))}
                    </span>
                  )}
                </Depth>
              </li>
            );
          })}
        </ul>
      </Section>
      <P dim>
        That is everything on file here. The internals live with the project itself
        {primary?.external || source ? ":" : "."}
      </P>
      <div className={s.chips}>
        <Links entry={entry} />
      </div>
      <Aside topic="architecture" />
      <Next>
        <Cmd chip to={`/contraband ${entry.slug}`}>
          back to {meta.title}
        </Cmd>
        <Cmd chip to="/stack" />
      </Next>
    </>
  );
}

const BAR = 18;

export function StackView({ args }: ViewProps) {
  const uses = stack();
  const focus = args.length > 0 ? matchTech(args.join(" ")) : undefined;
  const max = uses[0]?.projects.length ?? 1;

  if (focus) {
    return (
      <>
        <Title kicker={<Cmd to="/stack">stack</Cmd>} meta={`${focus.projects.length} ${focus.projects.length === 1 ? "thing uses" : "things use"} it`}>
          {focus.name}
        </Title>
        <ul className={s.drawers}>
          {focus.projects.map((entry, i) => (
            <Row key={entry.slug} item={{ entry }} index={i} />
          ))}
        </ul>
        <Next>
          <Cmd chip to="/stack">
            whole stack
          </Cmd>
          <Cmd chip to="/contraband" />
        </Next>
      </>
    );
  }

  return (
    <>
      <Title kicker="what it's all made of" meta={`${uses.length} technologies`}>
        Stack
      </Title>
      <Lead>
        Mostly Java and Spring Boot, with AWS and Kubernetes in the mix.
        <Depth min={1}>
          {" "}
          <span className={s.soft}>A fair amount of asking, “What happens if this breaks?”</span>
        </Depth>
      </Lead>
      <Section label="In the contraband" meta="by how many use it">
        <ul className={s.bars}>
          {uses.map((use) => (
            <li key={use.name} className={s.barRow}>
              <Cmd to={`/stack ${use.name}`} className={s.barName}>
                {use.name}
              </Cmd>
              <span className={s.bar} aria-hidden="true">
                {"█".repeat(Math.max(1, Math.round((use.projects.length / max) * BAR)))}
              </span>
              <span className={s.barCount}>
                {use.projects.length}
                <span className="visually-hidden"> {use.projects.length === 1 ? "thing" : "things"}</span>
              </span>
              <Depth min={2}>
                <span className={s.barProjects}>{use.projects.map((p) => p.meta.title).join(", ")}</span>
              </Depth>
            </li>
          ))}
        </ul>
      </Section>
      <Aside topic="architecture" />
      <Next>
        <Cmd chip to="/contraband" />
        <Cmd chip to="/experience" />
        <Cmd chip to="what do you think about software architecture?">
          on architecture
        </Cmd>
      </Next>
    </>
  );
}
