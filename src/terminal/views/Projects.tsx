import { useEffect, useRef, useState, type CSSProperties } from "react";
import { actionsFor } from "@/components/garage/actions";
import type { GarageSummary } from "@/content/types";
import { statusLabel } from "@/lib/garageStatus";
import { Art } from "../art/Art";
import { MARKS, shotText } from "../art/marks";
import { matchTech, project, projects, shortUrl, stack } from "../content";
import { Aside, Cmd, Depth, Ext, KV, Lead, Next, P, Section, Title } from "../present";
import { useBlock } from "../context";
import type { ViewProps } from "../types";
import s from "../terminal.module.css";
import { Provenance, ReleaseNotes, Version } from "./github";
import { day, useProjectRelease } from "./release-facts";

export const GARAGE_INTRO = "Side projects, experiments, and tools I wanted to exist.";

/**
 * A project's newest release as GitHub has it, or its curated status when
 * there is no release to show. Never a version typed by hand.
 */
function ReleaseMeta({ entry }: { entry: GarageSummary }) {
  const { stable, preview } = useProjectRelease(entry);
  const shown = stable ?? preview;
  const status = entry.meta.status && statusLabel[entry.meta.status].toLowerCase();
  if (!shown) return status ? <span className={s.itemMeta}>{status}</span> : null;
  return (
    <span className={s.itemMeta}>
      <Version release={shown} />
      {stable && preview && (
        <span className={s.dim}>
          {" "}
          · next <Version release={preview} plain />
        </span>
      )}
    </span>
  );
}

/**
 * A project screenshot. It is drawn in characters first, and the real image
 * develops over them once it has loaded, so the artwork is also the loading
 * state. `plain` keeps it as characters (Instant effort has no time for JPEGs).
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
          Source
        </Ext>
      )}
    </>
  );
}

function Featured({ entry, eager }: { entry: GarageSummary; eager: boolean }) {
  const { meta, slug } = entry;
  const { depth } = useBlock();
  return (
    <li className={s.feature}>
      <div className={s.featureShot}>
        <Cmd to={`/projects ${slug}`} className={s.shotLink} label={`Open ${meta.title}`}>
          <Shot entry={entry} eager={eager} />
        </Cmd>
      </div>
      <div className={s.featureBody}>
        <div className={s.itemHead}>
          <Cmd to={`/projects ${slug}`} className={s.itemName}>
            {meta.title}
          </Cmd>
          <ReleaseMeta entry={entry} />
        </div>
        <p className={s.hook}>{meta.hook ?? meta.description}</p>
        {depth >= 2 && meta.hook && <p className={s.dim}>{meta.description}</p>}
        <Depth min={2} tech>
          <p className={s.tech}>{meta.tech.join(" · ")}</p>
        </Depth>
        <div className={s.chips}>
          <Cmd chip to={`/projects ${slug}`}>
            open
          </Cmd>
          <Links entry={entry} />
        </div>
      </div>
    </li>
  );
}

function Drawer({ entry, index }: { entry: GarageSummary; index: number }) {
  const { meta, slug } = entry;
  return (
    <li className={s.drawer}>
      <span className={s.num} aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
      <Cmd to={`/projects ${slug}`} className={s.itemName}>
        {meta.title}
      </Cmd>
      <span className={s.drawerHook}>{meta.hook ?? meta.description}</span>
      <ReleaseMeta entry={entry} />
      <Depth min={2} tech>
        <span className={s.drawerTech}>{meta.tech.join(" · ")}</span>
      </Depth>
    </li>
  );
}

export function ProjectsView() {
  const { depth } = useBlock();
  const featured = projects.filter((p) => p.meta.featured);
  const rest = projects.filter((p) => !p.meta.featured);

  return (
    <>
      <Title kicker="the garage" meta={`${projects.length} side quests`}>
        Projects
      </Title>
      <Lead>
        {GARAGE_INTRO}
        <Depth min={1}>
          {" "}
          <span className={s.soft}>Some finished. Some still becoming.</span>
        </Depth>
      </Lead>

      {depth === 0 ? (
        <ul className={s.drawers}>
          {projects.map((entry, i) => (
            <Drawer key={entry.slug} entry={entry} index={i} />
          ))}
        </ul>
      ) : (
        <>
          <Section label="Pinned" meta={String(featured.length).padStart(2, "0")}>
            <ol className={s.features}>
              {featured.map((entry, i) => (
                <Featured key={entry.slug} entry={entry} eager={i === 0} />
              ))}
            </ol>
          </Section>
          <Section label="More in the drawers" meta={String(rest.length).padStart(2, "0")}>
            <ul className={s.drawers}>
              {rest.map((entry, i) => (
                <Drawer key={entry.slug} entry={entry} index={i} />
              ))}
            </ul>
          </Section>
        </>
      )}

      <Aside topic="projects" />
      <Next>
        {featured.slice(0, 3).map((entry) => (
          <Cmd chip key={entry.slug} to={`/projects ${entry.slug}`}>
            {entry.meta.title}
          </Cmd>
        ))}
        <Cmd chip to="/releases" />
      </Next>
    </>
  );
}

function nextProject(slug: string): GarageSummary {
  const i = projects.findIndex((p) => p.slug === slug);
  return projects[(i + 1) % projects.length];
}

/** The last few releases, newest first: a timeline in one line each. */
function ReleaseTimeline({ releases }: { releases: NonNullable<ReturnType<typeof useProjectRelease>["facts"]>["releases"] }) {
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

export function ProjectView({ args }: ViewProps) {
  const { depth, block } = useBlock();
  const entry = project(args[0]);
  const github = useProjectRelease(entry);
  const [notes, setNotes] = useState(false);
  if (!entry) return <UnknownProject name={args.join(" ")} />;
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
        <Title kicker={<Cmd to="/projects">projects</Cmd>}>{meta.title}</Title>
        {mark && depth >= 1 && <Art className={s.mark} lines={mark} />}
      </div>
      {meta.hook && <p className={s.projectHook}>{meta.hook}</p>}

      <Shot entry={entry} plain={depth === 0} eager />

      <Lead>{meta.description}</Lead>

      <KV
        rows={[
          shown && {
            k: stable ? "latest release" : "latest preview",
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
          license && { k: "license", v: license, min: 1, tech: true },
          { k: "built with", v: meta.tech.join(" · "), min: 1, tech: true },
          language && { k: "mostly", v: language, min: 2, tech: true },
          facts?.repo?.pushedAt && { k: "last push", v: day(facts.repo.pushedAt), min: 2, tech: true },
          facts?.repo && facts.repo.stars >= 5 && { k: "stars", v: String(facts.repo.stars), min: 3 },
          source && { k: "source", v: <Ext href={source}>{shortUrl(source)}</Ext>, min: 2, tech: true },
          meta.liveUrl && { k: "site", v: <Ext href={meta.liveUrl}>{shortUrl(meta.liveUrl)}</Ext>, min: 2 },
        ]}
      />
      {repo && <Provenance repos={[repo]} seed={block.seed} />}

      <div className={s.chips}>
        <Links entry={entry} />
        {shown && repo && (
          <button type="button" className={s.chip} aria-expanded={notes} onClick={() => setNotes((v) => !v)}>
            {notes ? "hide the notes" : "what's new"}
          </button>
        )}
      </div>
      {notes && shown && repo && <ReleaseNotes repo={repo} release={shown} />}

      {facts && facts.releases.length > 1 && (
        <Depth min={2}>
          <Section label="Release history" meta="from GitHub">
            <ReleaseTimeline releases={facts.releases.slice(0, depth >= 3 ? 6 : 4)} />
          </Section>
        </Depth>
      )}

      <Aside topic="projects" />
      <Next>
        <Cmd chip to={`how does ${meta.title} work?`}>
          how does it work?
        </Cmd>
        <Cmd chip to={`/projects ${upNext.slug}`}>
          next: {upNext.meta.title}
        </Cmd>
        <Cmd chip to="/projects">
          all projects
        </Cmd>
      </Next>
    </div>
  );
}

function UnknownProject({ name }: { name: string }) {
  return (
    <>
      <Title kicker="projects">No project called “{name}”</Title>
      <P>Here is what is actually in the Garage:</P>
      <div className={s.chips}>
        {projects.map((p) => (
          <Cmd chip key={p.slug} to={`/projects ${p.slug}`}>
            {p.meta.title}
          </Cmd>
        ))}
      </div>
    </>
  );
}

/**
 * "How does it work?" The Garage holds a description, a stack and links, not
 * a design document, so this says what is on file and points to the rest.
 */
export function HowView({ args }: ViewProps) {
  const entry = project(args[0]);
  if (!entry) return <UnknownProject name={args.join(" ")} />;
  const { meta } = entry;
  const { primary, source } = actionsFor(entry);
  const uses = stack();
  return (
    <>
      <Title kicker="how it works, as far as the Garage knows">{meta.title}</Title>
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
                          <Cmd to={`/projects ${p.slug}`}>{p.meta.title}</Cmd>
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
        <Cmd chip to={`/projects ${entry.slug}`}>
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
        <Title kicker={<Cmd to="/stack">stack</Cmd>} meta={`${focus.projects.length} in the garage`}>
          {focus.name}
        </Title>
        <ul className={s.drawers}>
          {focus.projects.map((entry, i) => (
            <Drawer key={entry.slug} entry={entry} index={i} />
          ))}
        </ul>
        <Next>
          <Cmd chip to="/stack">
            whole stack
          </Cmd>
          <Cmd chip to="/projects" />
        </Next>
      </>
    );
  }

  return (
    <>
      <Title kicker="what the work is made of" meta={`${uses.length} technologies`}>
        Stack
      </Title>
      <Lead>
        Mostly Java and Spring Boot, with AWS and Kubernetes in the mix.
        <Depth min={1}>
          {" "}
          <span className={s.soft}>A fair amount of asking, “What happens if this breaks?”</span>
        </Depth>
      </Lead>
      <Section label="In the garage" meta="by projects using it">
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
                <span className="visually-hidden"> {use.projects.length === 1 ? "project" : "projects"}</span>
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
        <Cmd chip to="/projects" />
        <Cmd chip to="/experience" />
        <Cmd chip to="what do you think about software architecture?">
          on architecture
        </Cmd>
      </Next>
    </>
  );
}
