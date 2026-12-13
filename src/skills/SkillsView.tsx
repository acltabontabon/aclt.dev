import { useId } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Title } from "@/terminal/present";
import { CATEGORIES, LISTED } from "./catalog";
import k from "./skills.module.css";

/**
 * /skills: a short, quiet index. One row per skill, the whole row a link:
 * glyph, command, name, one line. Nothing hidden is hinted at.
 */
export default function SkillsView() {
  const { first } = useBlock();
  const Heading = first ? "h2" : "h3";
  const base = useId();
  return (
    <>
      <Title kicker="crisgpt skills">Useful things. Questionable names.</Title>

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
                  <Cmd to={`/${skill.command}`} className={k.skill} label={`/${skill.command}: ${skill.name}. ${skill.line}`}>
                    <span className={k.glyph} aria-hidden="true">
                      {skill.glyph}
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
        Everything here runs in your browser; what you type into a skill isn&rsquo;t sent anywhere. <Cmd to="/privacy">What&rsquo;s kept</Cmd>
      </p>
    </>
  );
}
