import { latestShipped } from "@/github/facts";
import { useGithub } from "@/github/state";
import { site } from "@/site";
import { inProgress, profile, projectOf, projects, REPO_NAMES, shortUrl } from "../content";
import { Aside, Cmd, Depth, Ext, KV, Lead, Next, P, Section, Title } from "../present";
import { useBlock } from "../context";
import s from "../terminal.module.css";
import { Provenance, Version } from "./github";
import { day } from "./release-facts";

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
                    <Cmd to={`/contraband ${shippedEntry.slug}`}>{shippedEntry.meta.title}</Cmd> <Version release={shipped.release} plain />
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
                <Cmd to={`/contraband ${entry.slug}`}>{entry.meta.title}</Cmd>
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
                  <Cmd to={`/contraband ${entry.slug}`}>{entry.meta.title}</Cmd>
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
        <Cmd chip to="/contraband" />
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
        <Cmd chip to="/contraband" />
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
        <Cmd chip to="/contact" />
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
            k: "ships after hours",
            v: (
              <>
                {projects.length} pieces of contraband, all free, in <Cmd to="/contraband">/contraband</Cmd>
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
        <Cmd chip to="/contraband" />
        <Cmd chip to="/stack" />
      </Next>
    </>
  );
}
