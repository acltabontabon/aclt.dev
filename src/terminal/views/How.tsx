import { actionsFor } from "@/content/contraband";
import { project, projects } from "../content";
import { Aside, Cmd, Depth, Ext, Lead, Next, P, Section, Title } from "../present";
import type { ViewProps } from "../types";
import s from "../terminal.module.css";
import { NothingCalled } from "../contraband/Catalogue";

export function HowView({ args }: ViewProps) {
  const entry = project(args[0]);
  if (!entry) return <NothingCalled name={args.join(" ")} />;
  const { meta } = entry;
  const { primary, source } = actionsFor(entry);
  return (
    <>
      <Title kicker="how it works, as far as this place knows">{meta.title}</Title>
      <Lead>{meta.description}</Lead>
      <Section label="Built with">
        <ul className={s.plainList}>
          {meta.tech.map((tech) => {
            const others = projects.filter((p) => p.slug !== entry.slug && p.meta.tech.includes(tech));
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
      <P dim>That is everything on file here. The internals live with the project itself.</P>
      {(primary || source) && (
        <div className={s.chips}>
          {primary && <Ext chip href={primary.href}>{primary.label.toLowerCase()}</Ext>}
          {source && <Ext chip href={source.href}>source</Ext>}
        </div>
      )}
      <Aside topic="architecture" />
      <Next>
        <Cmd chip to={`/contraband ${entry.slug}`}>
          back to {meta.title}
        </Cmd>
        <Cmd chip to="/about" />
      </Next>
    </>
  );
}
