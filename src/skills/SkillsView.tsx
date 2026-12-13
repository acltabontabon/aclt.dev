import { Aside, Cmd, Depth, Lead, Next, P, Section, Title } from "@/terminal/present";
import { useTerminal } from "@/terminal/context";
import { CATEGORIES, SKILLS } from "./catalog";
import k from "./skills.module.css";

/** /skills: the catalogue, by category. Hidden skills show up once found. */
export default function SkillsView() {
  const { prefs } = useTerminal();
  const found = (id: string) => prefs.unlocked.includes(`skill:${id}`);
  const visible = SKILLS.filter((skill) => !skill.hidden);
  const hidden = SKILLS.filter((skill) => skill.hidden);

  return (
    <>
      <Title kicker="useful side quests" meta={`${visible.length} skills · ${hidden.filter((s) => found(s.id)).length} of ${hidden.length} hidden found`}>
        Skills
      </Title>
      <Lead>
        Small tools I would rather use than open another website. They run in your browser: no accounts, no tracking, and
        nothing you paste is sent anywhere.
      </Lead>
      <Depth min={1}>
        <P dim>Invoke one by name, or just ask: “when should I take leave next year?”, “format this JSON”.</P>
      </Depth>

      {CATEGORIES.map((category) => {
        const skills = SKILLS.filter((skill) => skill.category === category.id);
        if (skills.length === 0) return null;
        return (
          <Section key={category.id} label={category.label} meta={category.note}>
            <div className={k.catalog}>
              {skills.map((skill) => {
                const secret = skill.hidden && !found(skill.id);
                const commands = skill.commands.filter((command) => !command.hidden);
                return (
                  <div key={skill.id} className={k.skillRow}>
                    <div className={k.skillCmds}>
                      {secret ? (
                        <span className={k.redacted} aria-label="Not found yet">
                          /▒▒▒▒▒▒▒
                        </span>
                      ) : (
                        commands.map((command) => (
                          <Cmd key={command.name} to={`/${command.name}`}>
                            /{command.name}
                          </Cmd>
                        ))
                      )}
                    </div>
                    <div>
                      {secret ? (
                        <>
                          <p className={k.skillName}>
                            <span className={k.redacted} aria-hidden="true">
                              ████████ ███████████
                            </span>
                          </p>
                          <p className={k.skillTag}>Redacted until discovered. Keep typing things.</p>
                        </>
                      ) : (
                        <>
                          <p className={k.skillName}>{skill.name}</p>
                          <p className={k.skillSummary}>{skill.summary}</p>
                          <Depth min={2}>
                            <p className={k.skillTag}>{skill.tagline}</p>
                          </Depth>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>
        );
      })}

      <Aside topic="general" />
      <Next label="try">
        <Cmd chip to="/escape">
          plan next year's leave
        </Cmd>
        <Cmd chip to="/focus">
          focus for 25 minutes
        </Cmd>
        <Cmd chip to="/json">
          fix some JSON
        </Cmd>
        <Cmd chip to="/greet">
          send someone a greeting
        </Cmd>
      </Next>
    </>
  );
}
