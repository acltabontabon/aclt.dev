import { Art, Bowl } from "../art/Art";
import { KITCHEN } from "../art/kitchen";
import { useFrames } from "../art/motion";
import { profile, projects } from "../content";
import { EFFORTS, effortOf } from "../flavor/efforts";
import { MODELS, modelOf } from "../flavor/models";
import { FALLBACKS, GREETINGS, THEMES } from "../flavor/runtime";
import { pick } from "../lib/seed";
import { Aside, Cmd, Depth, KV, Lead, Next, P, Quote, Section, Title } from "../present";
import { VISIBLE } from "../registry";
import { useBlock, useTerminal } from "../context";
import type { EffortId, ModelId, ThemeId, ViewProps } from "../types";
import s from "../terminal.module.css";

/** The visible half of the command list. Hidden commands are for the curious. */
const HELP: { group: string; rows: [string, string][] }[] = [
  {
    group: "explore",
    rows: [
      ["/projects", "Things I've built"],
      ["/releases", "Recently shipped, from GitHub"],
      ["/now", "What I'm building lately"],
      ["/about", "Who made this"],
      ["/experience", "Where I've worked"],
      ["/contact", "Ways to reach me"],
    ],
  },
  {
    group: "skills",
    rows: [
      ["/skills", "Useful things. Questionable names."],
      ["/escape", "Plan leave around Philippine holidays"],
      ["/focus", "A focus timer that keeps running"],
      ["/meanwhile", "The same moment, everywhere you care about"],
      ["/json", "Format, validate and compare JSON"],
      ["/greet", "Make a greeting someone opens as a link"],
    ],
  },
  {
    group: "session",
    rows: [
      ["/home", "Back to the beginning"],
      ["/clear", "Clear the session"],
      ["/privacy", "What this site keeps, and what it talks to"],
    ],
  },
];

export function HelpView() {
  return (
    <>
      <Title kicker="everything is also clickable">Help</Title>
      <Lead>
        Type a command, or just ask in plain words. <span className={s.soft}>Nobody is expected to memorise any of this.</span>
      </Lead>
      {HELP.map(({ group, rows }) => (
        <Section key={group} label={group}>
          <ul className={s.helpList}>
            {rows.map(([command, text]) => (
              <li key={command} className={s.helpRow}>
                <Cmd to={command} className={s.helpCmd}>
                  {command}
                </Cmd>
                <span className={s.dim}>{text}</span>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      <Section label="try asking">
        <ul className={s.plainList}>
          {["what have you been building?", "what's the latest version of Habi?", "when is the next long weekend?", "i need to focus for 25 minutes"].map((q) => (
            <li key={q}>
              <Cmd to={q}>{q}</Cmd>
            </li>
          ))}
        </ul>
      </Section>
      <Depth min={1}>
        <Section label="keys">
          <KV
            rows={[
              { k: "/", v: "Open the command menu" },
              { k: "Tab", v: "Complete a command or a project name" },
              { k: "↑ ↓", v: "Walk through history or suggestions" },
              { k: "Esc", v: "Dismiss a menu" },
            ]}
          />
        </Section>
      </Depth>
      <Section label="how this works">
        <P dim>
          CrisGPT is not a language model. Nothing is generated: what you type is matched against this site's content by
          hand-written rules, and if the answer isn't here, it says so. Project releases are read from GitHub's public API.
          Skills run in your browser and keep nothing you type. The model and noodle effort below the prompt change how
          much is shown and in what voice, never the facts. There are a few commands this list does not mention.
        </P>
      </Section>
      <Next>
        <Cmd chip to="/projects" />
        <Cmd chip to="/skills" />
        <Cmd chip to="/about" />
      </Next>
    </>
  );
}

/** The honest answer to "are you an AI?". */
export function MetaView() {
  return (
    <>
      <Title kicker="model card">CrisGPT</Title>
      <Lead>Not a language model. A lookup table with a personality.</Lead>
      <KV
        rows={[
          { k: "provider", v: "Human-powered intelligence" },
          { k: "parameters", v: "One person" },
          { k: "training data", v: "Years of questionable decisions", min: 1 },
          { k: "inference", v: "Hand-written rules matching your words against this site's content" },
          { k: "hallucinations", v: "None by design. If it isn't on the site, I say so.", min: 1 },
          { k: "privacy", v: "Nothing you type is sent anywhere. The only outside requests are public release facts from GitHub." },
          { k: "system prompt", v: "Think it through. Then act.", min: 1 },
        ]}
      />
      <P dim>Powered by noodles. Not neural networks.</P>
      <Next>
        <Cmd chip to="/help" />
        <Cmd chip to="/model" />
        <Cmd chip to="/effort" />
      </Next>
    </>
  );
}

export function TopicView({ args }: ViewProps) {
  const { depth } = useBlock();
  const topic = profile.topics.find((t) => t.id === args[0]);
  if (!topic) return <FallbackView args={[]} data={undefined} />;
  const lines = depth === 0 ? topic.lines.slice(0, 1) : topic.lines;
  return (
    <>
      <Title kicker="from the site, in my own words">{topic.title}</Title>
      {lines.map((line, i) => (i === 0 ? <Lead key={line}>{line}</Lead> : <P key={line}>{line}</P>))}
      <Depth min={2}>{topic.quote && <Quote by={topic.quoteBy}>{topic.quote}</Quote>}</Depth>
      <Aside topic={topic.id === "architecture" ? "architecture" : "personal"} />
      <Next label="sources">
        {topic.sources.map((source) =>
          source.command.startsWith("/blog/") ? (
            <a key={source.command} className={s.chip} href={source.command}>
              {source.label}
            </a>
          ) : (
            <Cmd chip key={source.command} to={source.command}>
              {source.label}
            </Cmd>
          ),
        )}
        {topic.id === "noodles" && <Cmd chip to="/noodles" />}
      </Next>
    </>
  );
}

/** A bowl on the counter, steaming while someone says hello. */
function HelloBowl() {
  const frames = KITCHEN.aldente;
  const frame = useFrames(frames.length, 700, true);
  return <Art className={s.helloBowl} lines={frames[frame] ?? frames[0]} />;
}

export function GreetingView() {
  const { block } = useBlock();
  return (
    <div className={s.hello}>
      <HelloBowl />
      <div className={s.helloText}>
        <p className={s.helloLine}>{pick(GREETINGS, block.seed)}</p>
        <p className={s.helloSub}>Ask about a project, borrow a skill, or just look around.</p>
        <Next>
          <Cmd chip to="/projects" />
          <Cmd chip to="what have you been building?" />
          <Cmd chip to="/skills" />
        </Next>
      </div>
    </div>
  );
}

export function ThanksView() {
  return (
    <>
      <Lead>You're welcome. Tips are accepted in noodles.</Lead>
      <Next>
        <Cmd chip to="/contact" />
        <Cmd chip to="/projects" />
      </Next>
    </>
  );
}

/** Commands whose name, aliases or summary share a word with what was asked. */
function nearby(words: string[]): string[] {
  if (words.length === 0) return [];
  const scored = VISIBLE.map((def) => {
    const vocabulary = [def.name, ...(def.aliases ?? []), ...def.summary.toLowerCase().split(/[^a-z0-9]+/)].filter((w) => w.length > 2);
    const score = words.filter((word) => vocabulary.some((v) => v === word || (word.length > 3 && (v.startsWith(word) || word.startsWith(v))))).length;
    return { name: def.name, score };
  });
  return scored
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c) => `/${c.name}`);
}

export function FallbackView({ args }: ViewProps) {
  const { block } = useBlock();
  const related = nearby(args);
  return (
    <>
      <Lead>{pick(FALLBACKS, block.seed)}</Lead>
      <P dim>{related.length > 0 ? "These might be closer:" : "I only answer from what's on this site. These are safer ground:"}</P>
      <Next label="try">
        {related.map((command) => (
          <Cmd chip key={command} to={command} />
        ))}
        {related.length < 3 && <Cmd chip to="/projects" />}
        {related.length < 2 && <Cmd chip to="/skills" />}
        <Cmd chip to="/help" />
      </Next>
    </>
  );
}

/** An unknown slash command or URL. `args[0]` is what was typed, `args[1]` the nearest command. */
export function NotFoundView({ args }: ViewProps) {
  const [typed, suggestion] = args;
  return (
    <>
      <Title kicker="error 404">command not found: {typed || "?"}</Title>
      {suggestion ? (
        <P>
          Did you mean <Cmd to={suggestion}>{suggestion}</Cmd>?
        </P>
      ) : (
        <P>Nothing on the workbench by that name. Maybe it never was.</P>
      )}
      <Next label="try">
        {suggestion && <Cmd chip to={suggestion} />}
        <Cmd chip to="/help" />
        <Cmd chip to="/projects" />
        <Cmd chip to="/home" />
      </Next>
    </>
  );
}

/** Confirms a /model, /effort or /theme change. `args` = [kind, id]. */
export function SetView({ args }: ViewProps) {
  const { openPanel } = useTerminal();
  const [kind, id] = args;
  if (kind === "effort") {
    const effort = effortOf(id as EffortId);
    return (
      <div className={s.setLine} data-effort={effort.id}>
        <Bowl className={s.setBowl} steam={effort.steam} bowl={effort.bowl} active />
        <div>
          <P>
            Noodle effort set to <strong className={s.tint}>{effort.label}</strong>.
          </P>
          <P dim>{effort.descriptions[0]}</P>
          {effort.hidden && <P dim>You were not supposed to find this. Responses may break the fourth wall.</P>}
        </div>
      </div>
    );
  }
  if (kind === "model") {
    const model = modelOf(id as ModelId);
    return (
      <>
        <P>
          Model set to <strong>{model.label}</strong>.
        </P>
        <P dim>{model.tagline}</P>
        {model.hidden && <P dim>Undocumented. It only comes out at night.</P>}
      </>
    );
  }
  if (kind === "theme") {
    const theme = THEMES.find((t) => t.id === (id as ThemeId));
    return (
      <>
        <P>
          Theme set to <strong>{theme?.label ?? id}</strong>.
        </P>
        <P dim>{theme?.note}</P>
      </>
    );
  }
  return (
    <>
      <P>
        No {kind?.replace("unknown-", "")} called “{id}”.
      </P>
      <div className={s.chips}>
        <button type="button" className={s.chip} onClick={() => openPanel((kind?.replace("unknown-", "") as "effort") ?? "effort")}>
          show the options
        </button>
      </div>
    </>
  );
}

/** For /effort, /model and /theme typed without JavaScript-free fallback: lists the options inline. */
export function OptionsView({ args }: ViewProps) {
  const { prefs } = useTerminal();
  const kind = args[0];
  if (kind === "effort") {
    return (
      <ul className={s.helpList}>
        {EFFORTS.filter((e) => !e.hidden || prefs.unlocked.includes("forbidden")).map((effort) => (
          <li key={effort.id} className={s.helpRow}>
            <Cmd to={`/effort ${effort.id}`} className={s.helpCmd}>
              {effort.label}
            </Cmd>
            <span className={s.dim}>{effort.descriptions[0]}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (kind === "model") {
    return (
      <ul className={s.helpList}>
        {MODELS.filter((m) => !m.hidden || prefs.unlocked.includes("2am")).map((model) => (
          <li key={model.id} className={s.helpRow}>
            <Cmd to={`/model ${model.id}`} className={s.helpCmd}>
              {model.label}
            </Cmd>
            <span className={s.dim}>{model.tagline}</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={s.helpList}>
      {THEMES.filter((t) => !t.hidden || prefs.unlocked.includes("broth")).map((theme) => (
        <li key={theme.id} className={s.helpRow}>
          <Cmd to={`/theme ${theme.id}`} className={s.helpCmd}>
            {theme.label}
          </Cmd>
          <span className={s.dim}>{theme.note}</span>
        </li>
      ))}
    </ul>
  );
}

/** `ls`: the site as a directory listing. */
export function LsView() {
  return (
    <>
      <pre className={s.output}>
        {`drwxr-xr-x  projects/     ${String(projects.length).padStart(2)} items
drwxr-xr-x  skills/
-rw-r--r--  releases.log
-rw-r--r--  about.txt
-rw-r--r--  experience.log
-rw-r--r--  stack.yml
-rw-r--r--  now.status
-rw-r--r--  contact.vcf
-rwx------  .secrets      permission denied`}
      </pre>
      <Next label="open">
        <Cmd chip to="/projects" />
        <Cmd chip to="/skills" />
        <Cmd chip to="/releases" />
        <Cmd chip to="/about" />
        <Cmd chip to="/contact" />
      </Next>
    </>
  );
}
