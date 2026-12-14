import { site } from "@/site";
import { projects, shortUrl } from "../content";
import { Aside, Cmd, Ext, KV, Lead, Next, P, Section, Title } from "../present";
import s from "../terminal.module.css";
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
