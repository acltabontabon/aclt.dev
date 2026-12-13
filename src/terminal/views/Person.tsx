import { formatDate } from "@/lib/date";
import { site } from "@/site";
import { inProgress, post, posts, profile, projects, shortUrl } from "../content";
import { WELCOME_LINES } from "../flavor/runtime";
import Portrait from "../Portrait";
import { Aside, Cmd, Depth, Ext, KV, Lead, Next, P, Quote, Section, Title } from "../present";
import { useBlock, useTerminal } from "../context";
import s from "../terminal.module.css";

/** The newest thing in the Garage with a final release. */
function lastShipped() {
  return projects.find((p) => p.meta.version && !inProgress(p));
}

export function WelcomeView() {
  const { mood } = useTerminal();
  const shipped = lastShipped();
  return (
    <section className={s.welcome} aria-labelledby="welcome-title">
      <div className={s.welcomeArt}>
        <Portrait expression={mood} />
      </div>
      <div className={s.welcomeText}>
        <h1 id="welcome-title" className={s.welcomeName}>
          {site.name}
          <span className={s.welcomeRole}> · software &amp; side quests</span>
        </h1>
        <p className={s.motto}>
          Think it through.
          <br />
          Then <em>act.</em>
        </p>
        <p className={s.tagline}>{site.tagline}.</p>
        <ul className={s.boot} aria-label="Runtime status">
          {WELCOME_LINES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {shipped && (
          <p className={s.shipped}>
            <span className={s.shippedLabel}>recently shipped</span>
            <Cmd to={`/projects ${shipped.slug}`}>
              {shipped.meta.title} {shipped.meta.version}
            </Cmd>
            <span className={s.shippedHook}>{shipped.meta.hook}</span>
          </p>
        )}
        <p className={s.ask}>What would you like to explore?</p>
        <div className={s.chips}>
          <Cmd chip to="/projects" />
          <Cmd chip to="/writing" />
          <Cmd chip to="/about" />
          <Cmd chip to="/now" />
          <Cmd chip to="what have you been building?">
            “what have you been building?”
          </Cmd>
        </div>
        <p className={s.disclosure}>
          CrisGPT is not a language model. Answers are looked up from this site, by hand-written rules.
          <br />
          Powered by noodles. Not neural networks.
        </p>
      </div>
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
        An occasional <Cmd to="/writing">writer.</Cmd> A frequent <Cmd to="/projects">tinkerer.</Cmd>
      </P>
      <Depth min={2}>
        <KV
          rows={[
            { k: "role", v: "Backend engineer, maker of useful software, occasional writer" },
            { k: "tagline", v: `${site.tagline}.` },
            { k: "system prompt", v: "Think it through. Then act." },
          ]}
        />
      </Depth>
      <Aside topic="personal" />
      <Next>
        <Cmd chip to="/experience" />
        <Cmd chip to="/stack" />
        <Cmd chip to="/now" />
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
          <span className={s.soft}>Everything below is quoted or condensed from something I wrote at the time.</span>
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
                  <Cmd to={`/writing ${source.slug}`}>{source.meta.title}</Cmd>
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
        <Cmd chip to="/stack" />
        <Cmd chip to="/projects" />
        <Cmd chip to="/contact" />
        <Cmd chip to="what makes a good team?">
          on teams
        </Cmd>
      </Next>
    </>
  );
}

export function NowView() {
  const shipped = lastShipped();
  const cooking = projects.filter(inProgress);
  const recent = projects.slice(0, 3);
  const latestPost = posts[0];
  return (
    <>
      <Title kicker="inspecting the current state of the runtime">Now</Title>
      {profile.now && <Lead>{profile.now}</Lead>}
      <KV
        rows={[
          shipped && {
            k: "last shipped",
            v: (
              <>
                <Cmd to={`/projects ${shipped.slug}`}>{shipped.meta.title}</Cmd> {shipped.meta.version}
                <span className={s.dim}> · {formatDate(shipped.meta.date)}</span>
              </>
            ),
          },
          cooking.length > 0 && {
            k: "still cooking",
            v: cooking.map((entry, i) => (
              <span key={entry.slug}>
                {i > 0 && ", "}
                <Cmd to={`/projects ${entry.slug}`}>{entry.meta.title}</Cmd>
                {entry.meta.version && <span className={s.dim}> {entry.meta.version}</span>}
              </span>
            )),
          },
          {
            k: "recently touched",
            min: 1,
            v: recent.map((entry, i) => (
              <span key={entry.slug}>
                {i > 0 && ", "}
                <Cmd to={`/projects ${entry.slug}`}>{entry.meta.title}</Cmd>
              </span>
            )),
          },
          latestPost && {
            k: "last wrote",
            min: 1,
            v: (
              <>
                <Cmd to={`/writing ${latestPost.slug}`}>{latestPost.meta.title}</Cmd>
                <span className={s.dim}> · {formatDate(latestPost.meta.date)}</span>
              </>
            ),
          },
          { k: "garage", min: 2, v: `${projects.length} projects, ${cooking.length} unfinished` },
          { k: "notebook", min: 2, v: `${posts.length} notes` },
        ]}
      />
      <Depth min={1}>
        <P dim>Versions are read from each project's releases when the site is built, and it is rebuilt daily.</P>
      </Depth>
      <Depth min={2}>
        <Section label="Unverified telemetry">
          <KV
            rows={[
              { k: "broth levels", v: "optimal" },
              { k: "side projects avoided", v: "0" },
              { k: "provider", v: "human-powered intelligence" },
            ]}
          />
        </Section>
      </Depth>
      <Aside topic="projects" />
      <Next>
        <Cmd chip to="/projects" />
        {shipped && (
          <Cmd chip to={`/projects ${shipped.slug}`}>
            {shipped.meta.title}
          </Cmd>
        )}
        <Cmd chip to="/writing" />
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

export function GithubView() {
  const repos = projects.filter((p) => p.meta.github);
  return (
    <>
      <Title kicker="where the side quests are kept" meta={`${repos.length} repositories in the garage`}>
        GitHub
      </Title>
      <Lead>
        <Ext href={site.social.github}>{shortUrl(site.social.github)}</Ext>
      </Lead>
      <Depth min={1}>
        <ul className={s.drawers}>
          {repos.map((entry, i) => (
            <li key={entry.slug} className={s.drawer}>
              <span className={s.num} aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <Ext href={entry.meta.github!}>{shortUrl(entry.meta.github!).replace("github.com/", "")}</Ext>
              <span className={s.drawerHook}>{entry.meta.hook}</span>
              <Cmd to={`/projects ${entry.slug}`} className={s.itemMeta}>
                open
              </Cmd>
            </li>
          ))}
        </ul>
      </Depth>
      <Next>
        <Cmd chip to="/projects" />
        <Cmd chip to="/stack" />
      </Next>
    </>
  );
}

export function WhoamiView() {
  return (
    <>
      <pre className={s.output}>
        {`alvin
uid=1000(acltabontabon) groups=engineers,makers,occasional-writers,noodles`}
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
