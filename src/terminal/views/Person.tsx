import { useEffect, useState, type CSSProperties } from "react";
import { latestShipped } from "@/github/facts";
import { useGithub } from "@/github/state";
import { site } from "@/site";
import { inProgress, post, profile, projectOf, projects, REPO_NAMES, shortUrl } from "../content";
import { useMounted } from "@/skills/hooks";
import { BOOT_LINES, READY_LINE } from "../flavor/runtime";
import Portrait from "../Portrait";
import { Art } from "../art/Art";
import { useFrames } from "../art/motion";
import { effortOf } from "../flavor/efforts";
import { Aside, Cmd, Depth, Ext, KV, Lead, Next, P, Quote, Section, Title } from "../present";
import { useBlock, useTerminal } from "../context";
import s from "../terminal.module.css";
import { Provenance, Version } from "./github";
import { day } from "./release-facts";

/** The four ways in, offered on the welcome. Everything else is a / away. */
const STARTS: [string, string][] = [
  ["/projects", "show me the side quests"],
  ["/skills", "lend me a questionable skill"],
  ["/escape", "plan my strategic disappearance"],
  ["/greet", "help me make someone smile"],
];

/** Steam that rises for a while when the page opens, and again whenever someone leans in. */
function Steam({ steam, bowl }: { steam: readonly string[]; bowl: string }) {
  const [warm, setWarm] = useState(true);
  useEffect(() => {
    if (!warm) return;
    const timer = window.setTimeout(() => setWarm(false), 16_000);
    return () => window.clearTimeout(timer);
  }, [warm]);
  const frame = useFrames(steam.length, 760, warm);
  return (
    <span className={s.freshBowl} onPointerEnter={() => setWarm(true)} aria-hidden="true">
      <Art lines={[steam[frame] ?? steam[0], bowl]} />
    </span>
  );
}

/**
 * The most recent stable release across the Garage, from GitHub, served like a
 * dish: one line, like a notification. The date, the story and where the facts
 * came from are in the project's own answer, one click away.
 */
function Fresh() {
  const { facts } = useGithub();
  const { prefs } = useTerminal();
  const shipped = latestShipped(facts, REPO_NAMES);
  const entry = shipped && projectOf(shipped.repo);
  if (!shipped || !entry) return null;
  const effort = effortOf(prefs.effort);
  return (
    <p className={s.fresh}>
      <Steam steam={effort.steam} bowl={effort.bowl} />
      <Cmd
        to={`/projects ${entry.slug}`}
        className={s.freshLink}
        label={`${entry.meta.title} ${shipped.release.version}, fresh from the kitchen`}
      >
        <span className={s.freshName}>{entry.meta.title}</span>{" "}
        <span className={s.txVersion} key={shipped.release.tag}>
          <Version release={shipped.release} plain />
        </span>
        <span className={s.freshNote}> fresh from the kitchen</span>
        <span className={s.freshArrow} aria-hidden="true">
          →
        </span>
      </Cmd>
    </p>
  );
}

/**
 * A few lines pass through one line of the screen, then it settles on
 * "✓ CrisGPT ready." Prerendered settled; the passing lines are CSS, once the
 * page is live, so nothing waits and nothing moves.
 */
function Boot() {
  const mounted = useMounted();
  const [lines, setLines] = useState(BOOT_LINES[0]);
  useEffect(() => setLines(BOOT_LINES[Math.floor(Math.random() * BOOT_LINES.length)]), []);
  return (
    <p className={s.boot} data-live={mounted || undefined}>
      {lines.map((line, i) => (
        <span key={`${i}-${line}`} className={s.bootPass} style={{ "--i": i } as CSSProperties} aria-hidden="true">
          {line}
        </span>
      ))}
      <span className={s.bootReady} style={{ "--i": lines.length } as CSSProperties}>
        {READY_LINE}
      </span>
    </p>
  );
}

export function WelcomeView() {
  const { mood, prefs } = useTerminal();
  const { first } = useBlock();
  const Name = first ? "h1" : "h2";
  const expression = mood !== "neutral" ? mood : prefs.effort === "forbidden" ? "wide" : "neutral";
  return (
    <section className={s.welcome} aria-labelledby="welcome-title">
      <figure className={s.welcomeArt}>
        <Portrait expression={expression} assemble idle />
      </figure>

      <div className={s.welcomeIntro}>
        <Boot />
        <Name id="welcome-title" className={s.welcomeName}>
          aclt<span>.dev</span>
        </Name>
        <p className={s.tagline}>
          {site.name}. {site.tagline}.
        </p>
        <p className={s.motto}>
          Think it through. Then <span>act.</span>
        </p>
        <Fresh />
      </div>

      <nav className={s.starts} aria-label="Suggested commands">
        <ul>
          {STARTS.map(([command, text]) => (
            <li key={command}>
              {/* an invitation, in words you could type yourself; the command it runs is a quiet aside */}
              <Cmd to={command} className={s.start} label={`${text} (${command})`}>
                <span className={s.startText}>
                  <span className={s.startMark} aria-hidden="true">›</span> {text}
                </span>
                <span className={s.startCmd} aria-hidden="true">{command}</span>
              </Cmd>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

export function AboutView() {
  return (
    <>
      <Title kicker={site.name}>A self-portrait, in the margins.</Title>
      <div className={s.statements}>
        <section className={s.statement}>
          <h3>
            I build <em>useful things.</em>
          </h3>
          <Depth min={1}>
            <p>
              Useful to someone. Usually me, at first. <Cmd to="/projects draft-canvas">Draft Canvas</Cmd> for a diagram to
              explain. <Cmd to="/projects vortex">Vortex</Cmd> for a service to test.{" "}
              <Cmd to="/projects scuttle">Scuttle</Cmd> for a computer to clean.
            </p>
          </Depth>
        </section>
        <section className={s.statement}>
          <h3>I care about how the pieces fit.</h3>
          <Depth min={1}>
            <p>
              Mostly Java and Spring Boot, with AWS and Kubernetes in the mix. A fair amount of asking, “What happens if
              this breaks?”
            </p>
          </Depth>
        </section>
        <section className={s.statement}>
          <h3>
            And yes, there are <em>noodles.</em>
          </h3>
          <Depth min={1}>
            <p>
              Games. Podcasts. One more Reddit thread. Sometimes Steam “for a few minutes.” That remains an unreliable
              estimate.
            </p>
          </Depth>
        </section>
      </div>
      <P>
        A frequent <Cmd to="/projects">tinkerer.</Cmd>
      </P>
      <Depth min={2}>
        <KV
          rows={[
            { k: "role", v: "Backend engineer, maker of useful software" },
            { k: "tagline", v: `${site.tagline}.` },
            { k: "system prompt", v: "Think it through. Then act." },
          ]}
        />
      </Depth>
      <Aside topic="personal" />
      <Depth min={1}>
        <Section label="about this site">
          <P dim>
            {site.brand} is a small, independent place for software made after hours, out of curiosity.
          </P>
          <P dim>
            CrisGPT is not a language model. Nothing is generated: what you type is matched against this site's own
            content by hand-written rules, and if the answer isn't here, it says so. Release facts come from GitHub. The
            skills run in your browser. <Cmd to="/privacy">What it keeps</Cmd>.
          </P>
        </Section>
      </Depth>
      <Next>
        <Cmd chip to="/projects" />
        <Cmd chip to="/experience" />
        <Cmd chip to="/contact" />
        <Cmd chip to="why noodles?" />
      </Next>
    </>
  );
}

export function ExperienceView() {
  const { depth } = useBlock();
  return (
    <>
      <Title kicker="the professional journey, as told in the posts">Experience</Title>
      <Lead>
        The chapters so far.
        <Depth min={1}>
          {" "}
          <span className={s.soft}>Quoted or condensed from what I wrote at the time.</span>
        </Depth>
      </Lead>
      <ol className={s.timeline}>
        {profile.experience.map((job) => {
          const source = post(job.source);
          return (
            <li key={job.org} className={s.chapter}>
              <div className={s.itemHead}>
                <h3 className={s.chapterOrg}>{job.org}</h3>
                <span className={s.itemMeta}>{job.when}</span>
              </div>
              <ul className={s.plainList}>
                {(depth === 0 ? job.lines.slice(0, 1) : job.lines).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <Depth min={2}>
                {job.detail.length > 0 && (
                  <ul className={`${s.plainList} ${s.dim}`}>
                    {job.detail.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </Depth>
              <Depth min={3}>{job.quote && <Quote>{job.quote}</Quote>}</Depth>
              {source && (
                <p className={s.sourceLine}>
                  <span className={s.itemMeta}>source</span>{" "}
                  <a className={s.ext} href={`/blog/${source.slug}`}>
                    {source.meta.title}
                  </a>
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <Depth min={1}>
        <P dim>
          After hours: {projects.length} side quests in <Cmd to="/projects">the Garage</Cmd>. For titles and dates in
          the usual format, <Ext href={site.social.linkedin}>LinkedIn</Ext> has them.
        </P>
      </Depth>
      <Aside topic="personal" />
      <Next>
        <Cmd chip to="/projects" />
        <Cmd chip to="/contact" />
        <Cmd chip to="what makes a good team?">
          on teams
        </Cmd>
      </Next>
    </>
  );
}

/**
 * /now, kept honest: what GitHub says shipped and where the repositories have
 * been busy, apart from anything written by hand. Activity is activity, not a
 * roadmap.
 */
export function NowView() {
  const { facts } = useGithub();
  const { block, depth } = useBlock();
  const shipped = latestShipped(facts, REPO_NAMES);
  const shippedEntry = shipped && projectOf(shipped.repo);
  const busy = REPO_NAMES.map((repo) => ({ repo, entry: projectOf(repo), pushed: facts.repos[repo.toLowerCase()]?.repo?.pushedAt }))
    .filter((r): r is { repo: string; entry: NonNullable<typeof r.entry>; pushed: string } => Boolean(r.entry && r.pushed))
    .sort((a, b) => Date.parse(b.pushed) - Date.parse(a.pushed))
    .slice(0, [2, 3, 5, 6][depth]);
  const cooking = projects.filter(inProgress);

  return (
    <>
      <Title kicker="the current state of the runtime">Now</Title>
      {profile.now ? <Lead>{profile.now}</Lead> : <Lead>Mostly building. Here is the evidence.</Lead>}

      <Section label="Shipped lately" meta="GitHub releases">
        {shipped && shippedEntry ? (
          <KV
            rows={[
              {
                k: "latest stable",
                v: (
                  <>
                    <Cmd to={`/projects ${shippedEntry.slug}`}>{shippedEntry.meta.title}</Cmd> <Version release={shipped.release} plain />
                    <span className={s.dim}> · {day(shipped.release.publishedAt)}</span>
                  </>
                ),
              },
            ]}
          />
        ) : (
          <P dim>No release on record right now.</P>
        )}
      </Section>

      {busy.length > 0 && (
        <Section label="Recently active" meta="last push, any branch">
          <ul className={s.plainList}>
            {busy.map(({ entry, pushed }) => (
              <li key={entry.slug}>
                <Cmd to={`/projects ${entry.slug}`}>{entry.meta.title}</Cmd>
                <span className={s.dim}> · pushed {day(pushed)}</span>
              </li>
            ))}
          </ul>
          <P dim>A push means the code moved. It doesn't promise what comes next.</P>
        </Section>
      )}

      {cooking.length > 0 && (
        <Depth min={1}>
          <Section label="Labelled unfinished" meta="by me">
            <P>
              {cooking.map((entry, i) => (
                <span key={entry.slug}>
                  {i > 0 && " · "}
                  <Cmd to={`/projects ${entry.slug}`}>{entry.meta.title}</Cmd>
                </span>
              ))}
            </P>
          </Section>
        </Depth>
      )}

      <Provenance repos={REPO_NAMES} seed={block.seed} />
      <Aside topic="projects" />
      <Next>
        <Cmd chip to="/releases" />
        <Cmd chip to="/projects" />
      </Next>
    </>
  );
}

function ContactRows() {
  return (
    <KV
      rows={[
        { k: "email", v: <Ext href={`mailto:${site.email}`}>{site.email}</Ext> },
        { k: "github", v: <Ext href={site.social.github}>{shortUrl(site.social.github)}</Ext> },
        { k: "linkedin", v: <Ext href={site.social.linkedin}>{shortUrl(site.social.linkedin)}</Ext> },
        { k: "facebook", v: <Ext href={site.social.facebook}>{shortUrl(site.social.facebook)}</Ext>, min: 2 },
      ]}
    />
  );
}

export function ContactView() {
  return (
    <>
      <Title kicker="ways to reach the human">Contact</Title>
      <Lead>Email works best.</Lead>
      <ContactRows />
      <Aside topic="personal" />
      <Next>
        <Cmd chip to="/about" />
        <Cmd chip to="/experience" />
        <Cmd chip to="/projects" />
      </Next>
    </>
  );
}

export function WhoamiView() {
  return (
    <>
      <pre className={s.output}>
        {`alvin
uid=1000(acltabontabon) groups=engineers,makers,noodles`}
      </pre>
      <P>
        {site.name}. {site.tagline}.
      </P>
      <Next>
        <Cmd chip to="/about" />
        <Cmd chip to="/experience" />
      </Next>
    </>
  );
}

/** Hidden, but it works: background and contact in one place. No availability claim. */
export function HireView() {
  return (
    <>
      <Title kicker="procurement has entered the chat">Hire</Title>
      <Lead>
        Evaluating the candidate. <span className={s.soft}>The candidate is also the HR department.</span>
      </Lead>
      <KV
        rows={[
          { k: "builds", v: "Backend systems, mostly Java and Spring Boot, with AWS and Kubernetes in the mix" },
          {
            k: "has worked at",
            v: profile.experience.map((job) => job.org).join(", "),
          },
          {
            k: "ships after hours",
            v: (
              <>
                {projects.length} projects in <Cmd to="/projects">the Garage</Cmd>
              </>
            ),
          },
          { k: "salary expectation", v: "Competitive. Payable partly in noodles.", min: 1 },
        ]}
      />
      <Section label="Skip the recruiter">
        <ContactRows />
      </Section>
      <Next>
        <Cmd chip to="/experience" />
        <Cmd chip to="/projects" />
        <Cmd chip to="/stack" />
      </Next>
    </>
  );
}
