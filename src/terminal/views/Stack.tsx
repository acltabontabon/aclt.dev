import { actionsFor, type Contraband } from "@/content/contraband";
import { matchTech, project, stack } from "../content";
import { Aside, Cmd, Depth, Ext, Lead, Next, P, Section, Title } from "../present";
import type { ViewProps } from "../types";
import s from "../terminal.module.css";
import { NothingCalled } from "../contraband/Catalogue";

/*
 * What the contraband is made of (/stack), and "how does it work?", which
 * says what is on file here and points to the project for the rest.
 */

/** Where to get it, in one or two words each. */
function Links({ entry }: { entry: Contraband }) {
  const { primary, source } = actionsFor(entry);
  return (
    <>
      {primary && (
        <Ext chip href={primary.href}>
          {primary.label.toLowerCase()}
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

/** One thing that uses a technology: its name and what it does. */
function Row({ entry, index }: { entry: Contraband; index: number }) {
  return (
    <li className={s.drawer}>
      <span className={s.num} aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
      <Cmd to={`/contraband ${entry.slug}`} className={s.itemName}>
        {entry.meta.title}
      </Cmd>
      <span className={s.drawerHook}>{entry.meta.line}</span>
    </li>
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
            const others =
              uses.find((u) => u.name === tech)?.projects.filter((p) => p.slug !== entry.slug) ?? [];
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
        {primary || source ? ":" : "."}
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
        <Title
          kicker={<Cmd to="/stack">stack</Cmd>}
          meta={`${focus.projects.length} ${focus.projects.length === 1 ? "thing uses" : "things use"} it`}
        >
          {focus.name}
        </Title>
        <ul className={s.drawers}>
          {focus.projects.map((entry, i) => (
            <Row key={entry.slug} entry={entry} index={i} />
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
        <Cmd chip to="/about" />
        <Cmd chip to="what do you think about software architecture?">
          on architecture
        </Cmd>
      </Next>
    </>
  );
}
