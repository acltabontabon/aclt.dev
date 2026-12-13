import { Bowl } from "../art/Art";
import { profile, projects } from "../content";
import { EFFORTS, effortOf } from "../flavor/efforts";
import { MODELS, modelOf } from "../flavor/models";
import { FALLBACKS, GREETINGS, THEMES } from "../flavor/runtime";
import { pick } from "../lib/seed";
import { Aside, Cmd, Depth, KV, Lead, Next, P, Quote, Section, Title } from "../present";
import { useBlock, useTerminal } from "../context";
import type { EffortId, ModelId, ThemeId, ViewProps } from "../types";
import s from "../terminal.module.css";

/** The visible half of the command list. Hidden commands are for the curious. */
const HELP: { group: string; rows: [string, string][] }[] = [
  {
    group: "explore",
    rows: [
      ["/projects [name]", "The Garage: things I've built"],
      ["/writing [note]", "Articles and thoughts"],
      ["/about", "Who this is"],
      ["/experience", "The professional journey"],
      ["/stack [tech]", "What the work is made of"],
      ["/now", "What's shipping and what's still cooking"],
      ["/contact", "Ways to reach me"],
      ["/github", "Where the code lives"],
    ],
  },
  {
    group: "skills",
    rows: [
      ["/skills", "Useful side quests that run in your browser"],
      ["/escape [year]", "Plan leave around Philippine holidays"],
      ["/focus [minutes]", "A focus timer that keeps running"],
      ["/json [json]", "Format, validate and compare JSON"],
      ["/greet [occasion]", "Make a greeting someone opens as a link"],
    ],
  },
  {
    group: "runtime",
    rows: [
      ["/model [name]", "Change CrisGPT's personality"],
      ["/effort [level]", "Change noodle effort"],
      ["/theme [name]", "Change the terminal theme"],
    ],
  },
  {
    group: "session",
    rows: [
      ["/home", "Back to the welcome"],
      ["/clear", "Clear the session"],
      ["/privacy", "What this site keeps in your browser"],
      ["/help", "This list"],
    ],
  },
];

export function HelpView() {
  return (
    <>
      <Title kicker="everything is also clickable">Help</Title>
      <Lead>
        Type a command, or just ask. <span className={s.soft}>Nobody is expected to memorise any of this.</span>
      </Lead>
      {HELP.map(({ group, rows }) => (
        <Section key={group} label={group}>
          <ul className={s.helpList}>
            {rows.map(([usage, text]) => {
              const command = usage.split(" ")[0];
              return (
                <li key={usage} className={s.helpRow}>
                  <Cmd to={command} className={s.helpCmd}>
                    {command}
                    <span className={s.helpArg}>{usage.slice(command.length)}</span>
                  </Cmd>
                  <span className={s.dim}>{text}</span>
                </li>
              );
            })}
          </ul>
        </Section>
      ))}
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
      <P dim>
        CrisGPT is not a language model. Nothing is generated and nothing you type leaves this page: answers are
        looked up from the site by hand-written rules. Provider: human-powered intelligence. There are a few
        commands this list does not mention.
      </P>
      <Next>
        <Cmd chip to="/projects" />
        <Cmd chip to="/writing" />
        <Cmd chip to="/about" />
        <Cmd chip to="/effort" />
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
          { k: "privacy", v: "Nothing you type is sent anywhere. There is no server to send it to." },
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
  if (!topic) return <FallbackView />;
  const lines = depth === 0 ? topic.lines.slice(0, 1) : topic.lines;
  return (
    <>
      <Title kicker="from the site, in my own words">{topic.title}</Title>
      {lines.map((line, i) => (i === 0 ? <Lead key={line}>{line}</Lead> : <P key={line}>{line}</P>))}
      <Depth min={2}>{topic.quote && <Quote by={topic.quoteBy}>{topic.quote}</Quote>}</Depth>
      <Aside topic={topic.id === "architecture" ? "architecture" : "personal"} />
      <Next label="sources">
        {topic.sources.map((source) => (
          <Cmd chip key={source.command} to={source.command}>
            {source.label}
          </Cmd>
        ))}
        {topic.id === "noodles" && <Cmd chip to="/noodles" />}
      </Next>
    </>
  );
}

export function GreetingView() {
  const { block } = useBlock();
  return (
    <>
      <Lead>{pick(GREETINGS, block.seed)}</Lead>
      <Next label="try">
        <Cmd chip to="/projects" />
        <Cmd chip to="/about" />
        <Cmd chip to="what have you been building?" />
        <Cmd chip to="/help" />
      </Next>
    </>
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

export interface SearchHit {
  slug: string;
  title: string;
  /** 1-based paragraph number, shown like a line number. */
  line: number;
  text: string;
}

export interface SearchData {
  query: string;
  terms: string[];
  hits: SearchHit[];
}

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return <>{text}</>;
  const pattern = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return (
    <>
      {text.split(pattern).map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : <span key={i}>{part}</span>))}
    </>
  );
}

function excerpt(text: string, terms: string[]): string {
  if (text.length <= 220) return text;
  const lower = text.toLowerCase();
  const at = Math.max(0, Math.min(...terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0), text.length));
  const start = Math.max(0, at - 70);
  return `${start > 0 ? "…" : ""}${text.slice(start, start + 220).trim()}${start + 220 < text.length ? "…" : ""}`;
}

/** No command matched, so the notebook is searched instead, grep-style. */
export function SearchView({ data }: ViewProps) {
  const { depth, block } = useBlock();
  const result = data as SearchData | undefined;
  if (!result || result.hits.length === 0) return <FallbackView />;
  const limit = [3, 5, 8, 12][depth];
  const hits = result.hits.slice(0, limit);
  return (
    <>
      <P dim>
        No command for that, so I searched the notebook instead.{" "}
        {result.hits.length} {result.hits.length === 1 ? "match" : "matches"} for {result.terms.map((t) => `“${t}”`).join(" ")}
        {result.hits.length > hits.length ? `, showing ${hits.length}` : ""}.
      </P>
      <ol className={s.grep}>
        {hits.map((hit) => (
          <li key={`${hit.slug}-${hit.line}`} className={s.grepHit}>
            <Cmd to={`/writing ${hit.slug}`} className={s.grepFile}>
              writing/{hit.slug}
              <span className={s.grepLine}>:{hit.line}</span>
            </Cmd>
            <p>
              <Highlight text={excerpt(hit.text, result.terms)} terms={result.terms} />
            </p>
          </li>
        ))}
      </ol>
      <Aside topic="writing" salt={block.seed} />
      <Next>
        <Cmd chip to="/writing" />
        <Cmd chip to="/help" />
      </Next>
    </>
  );
}

export function FallbackView() {
  const { block } = useBlock();
  return (
    <>
      <Lead>{pick(FALLBACKS, block.seed)}</Lead>
      <P dim>I only answer from what's on this site. These are safer ground:</P>
      <Next label="try">
        <Cmd chip to="/projects" />
        <Cmd chip to="/writing" />
        <Cmd chip to="/about" />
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
drwxr-xr-x  writing/
-rw-r--r--  about.txt
-rw-r--r--  experience.log
-rw-r--r--  stack.yml
-rw-r--r--  now.status
-rw-r--r--  contact.vcf
-rwx------  .secrets      permission denied`}
      </pre>
      <Next label="open">
        <Cmd chip to="/projects" />
        <Cmd chip to="/writing" />
        <Cmd chip to="/about" />
        <Cmd chip to="/experience" />
        <Cmd chip to="/stack" />
        <Cmd chip to="/now" />
        <Cmd chip to="/contact" />
      </Next>
    </>
  );
}
