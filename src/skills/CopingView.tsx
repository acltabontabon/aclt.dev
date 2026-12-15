import { useId } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Title } from "@/terminal/present";
import { CATEGORIES, LISTED } from "./catalog";
import { Specimen } from "./Specimen";
import k from "./skills.module.css";

/**
 * /coping: a short, quiet index of coping mechanisms. One row per tool, the whole row a link:
 * its specimen (a small drawing of the tool's own picture; /sos keeps a plain glyph), command,
 * name, one line. Nothing hidden is hinted at.
 */
export default function CopingView() {
  const { first } = useBlock();
  const Heading = first ? "h2" : "h3";
  const base = useId();
  return (
    <>
      <Title kicker="useful things, questionable names">Coping mechanisms</Title>

      {CATEGORIES.map((category) => {
        const skills = LISTED.filter((skill) => skill.category === category.id);
        if (skills.length === 0) return null;
        const id = `${base}-${category.id}`;
        return (
          <section key={category.id} className={k.group} aria-labelledby={id}>
            <Heading id={id} className={k.groupLabel}>
              {category.label}
            </Heading>
            <ul className={k.skillList}>
              {skills.map((skill) => (
                <li key={skill.id}>
                  <Cmd to={`/${skill.command}`} className={k.skill}>
                    <span className={k.glyph} aria-hidden="true">
                      {skill.command === "sos" ? skill.glyph : <Specimen command={skill.command} className={k.specimen} />}
                    </span>
                    <span className={k.command}>/{skill.command}</span>
                    <span className={k.name}>{skill.name}</span>
                    <span className={k.line}>{skill.line}</span>
                    <span className={k.go} aria-hidden="true">
                      →
                    </span>
                  </Cmd>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <p className={k.privacy}>
        These tools run in your browser. You choose what to share. <Cmd to="/privacy">What&rsquo;s kept</Cmd>
      </p>
    </>
  );
}
