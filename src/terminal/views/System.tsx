import { useEffect, useRef, useState } from "react";
import { Art } from "../art/Art";
import { KITCHEN } from "../art/kitchen";
import { useFrames } from "../art/motion";
import { clarificationOf } from "../clarify";
import { profile, projects } from "../content";
import { pick } from "../lib/seed";
import { Aside, Cmd, Depth, KV, Lead, Next, P, Quote, Section, Title } from "../present";
import { VISIBLE } from "../registry";
import { useBlock } from "../context";
import type { EffortId, ViewProps } from "../types";
import s from "../terminal.module.css";

/** The visible half of the command list. Hidden commands are for the curious. */
const HELP: { group: "explore" | "coping" | "session"; rows: [string, string][] }[] = [
  {
    group: "coping",
    rows: [
      ["/coping", "Every tool, for problems you inherited"],
      ["/escape", "Plan your leave to work fewer days, legally"],
      ["/focus", "Focus timer. Results not guaranteed"],
      ["/capitalism", "What survives tax and deductions"],
      ["/underpaid", "Your pay against published statistics"],
      ["/meanwhile", "Time zones, and a meeting time nobody hates"],
      ["/dsm", "Remember what you did before someone asks"],
      ["/json", "Format, validate and diff that JSON mess"],
      ["/decide", "Let chance decide, then blame it"],
      ["/greet", "Feelings, delivered as a link"],
      ["/sos", "Emergency numbers, Philippines. No joke"],
    ],
  },
  {
    group: "explore",
    rows: [
      ["/freeshit", "Software I made. It's free. Take it"],
      ["/about", "The human responsible for all this"],
    ],
  },
  {
    group: "session",
    rows: [
      ["/model", "Who answers: CrisGPT, Architect or Unhinged"],
      ["/effort", "How much detail: Instant, Al dente or Slow-cooked"],
      ["/home", "Back to the beginning"],
      ["/clear", "Clear the session"],
      ["/privacy", "What this site keeps, and what it talks to"],
    ],
  },
];

/** Plain questions that work, so nobody has to learn a single command. */
const ASK = ["got any free software?", "when is the next long weekend?", "am I underpaid?", "help me decide where to eat"];

/**
 * What there is, and how to ask for it. Instant: the commands. Al dente: and
 * how to ask in plain words. Slow-cooked: and the keys, and how any of it works.
 * The Architect puts the how-it-works first; it can't help it.
 */
export function HelpView() {
  const { model } = useBlock();
  const how = (
    <Depth min={2} tech>
      <Section label="how this works">
        <P dim>
          CrisGPT matches your words to this site’s content using hand-written rules. GitHub supplies the project versions.
          The tools run in your browser. See <Cmd to="/privacy">/privacy</Cmd> for what stays on this device.
          The personality changes the voice; noodle effort changes how much is shown. Neither changes a fact.
        </P>
      </Section>
    </Depth>
  );
  return (
    <>
      <Title kicker={model.id === "architect" ? "system overview" : model.id === "unhinged" ? "a map of the chaos" : "everything is also clickable"}>Help</Title>
      <Lead>
        Ask in plain words, or type <kbd className={s.key}>/</kbd> for commands.{" "}
        <span className={s.soft}>Nobody is expected to memorise any of this.</span>
      </Lead>
      {model.techFirst && how}
      {HELP.map(({ group, rows }) => (
        <Section key={group} label={model.groups[group]}>
          <ul>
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
      <Depth min={1}>
        <Section label="or just ask">
          <ul className={s.plainList}>
            {ASK.map((q) => (
              <li key={q}>
                <Cmd to={q}>{q}</Cmd>
              </li>
            ))}
          </ul>
        </Section>
      </Depth>
      <Depth min={2}>
        <Section label="keys">
          <KV
            rows={[
              { k: "/", v: "Open the command menu" },
              { k: "Tab", v: "Complete a command or a name" },
              { k: "↑ ↓", v: "Walk through history or suggestions" },
              { k: "Esc", v: "Dismiss a menu or tuck the terminal away in a tool" },
            ]}
          />
        </Section>
      </Depth>
      {!model.techFirst && how}
      <Aside />
      <Next>
        <Cmd chip to="/freeshit" />
        <Cmd chip to="/coping" />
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
          { k: "privacy", v: "Nothing you type is sent anywhere. Outside requests are only for public facts: releases from GitHub, and a weather forecast if /escape is asked for one." },
          { k: "system prompt", v: "Think it through. Then act.", min: 1 },
        ]}
      />
      <P dim>Powered by noodles. Not neural networks.</P>
      <Depth min={1}>
        <P dim>
          The personalities are presentation, not models: the same lookup in three voices. Noodle effort decides how much of
          what's here you see. Neither invents anything.
        </P>
      </Depth>
      <Aside topic="architecture" />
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
  if (!topic) return <FallbackView args={[]} />;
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

/** A bowl on the counter, steaming while someone says hello: as big as the effort it was asked with. */
function HelloBowl({ effort }: { effort: EffortId }) {
  const frames = KITCHEN[effort];
  // it steams while it can be seen: a hello scrolled away long ago doesn't keep a timer going
  const bowl = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = bowl.current;
    if (!el || typeof IntersectionObserver === "undefined") return setSeen(true);
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const frame = useFrames(frames.length, 700, seen);
  return <Art ref={bowl} className={s.helloBowl} lines={frames[frame] ?? frames[0]} />;
}

/** Hello, back, in the personality's voice. More effort, more ways to carry on; never more words for their own sake. */
export function GreetingView() {
  const { block, model, effort } = useBlock();
  return (
    <div className={s.hello}>
      <HelloBowl effort={effort.id} />
      <div className={s.helloText}>
        <p className={s.helloLine}>{pick(model.greetings, block.seed)}</p>
        <Depth min={1}>
          <p className={s.helloSub}>{model.greetingNext}</p>
        </Depth>
        <Depth min={2}>
          <ul className={s.plainList}>
            {ASK.map((q) => (
              <li key={q}>
                <Cmd to={q}>{q}</Cmd>
              </li>
            ))}
          </ul>
        </Depth>
        <Next>
          <Cmd chip to="/freeshit" />
          <Cmd chip to="/coping" />
          <Cmd chip to="/help" />
        </Next>
      </div>
    </div>
  );
}

export function ThanksView() {
  const { block, model } = useBlock();
  return (
    <>
      <Lead>{pick(model.thanks, block.seed)}</Lead>
      <Next>
        <Cmd chip to="/freeshit" />
        <Cmd chip to="/coping" />
      </Next>
    </>
  );
}

/** "Tell me a joke": the personality's own material, labelled as what it is. */
export function JokeView() {
  const { block, model } = useBlock();
  const pool = Object.values(model.asides).flat();
  return (
    <>
      <Lead>{pick(pool, block.seed)}</Lead>
      <Depth min={1}>
        <P dim>
          {model.id === "architect"
            ? "That was a joke. It has been documented as one, for the avoidance of doubt."
            : model.id === "unhinged"
              ? "I have more. They get worse. That's the point."
              : "That's the whole act. The tools are better than the jokes."}
        </P>
      </Depth>
      <Next>
        <Cmd chip to="/model" />
        <Cmd chip to="/coping" />
      </Next>
    </>
  );
}

/** When a question could mean more than one thing here: ask, with a few choices. Never a guess. */
export function ClarifyView({ args }: ViewProps) {
  const { model } = useBlock();
  const entry = clarificationOf(args[0] ?? "");
  if (!entry) return <FallbackView args={[]} />;
  return (
    <>
      <Lead>{entry.sincere ? entry.ask : model.clarify}</Lead>
      <ul className={s.choices}>
        {entry.options.map((option) => (
          <li key={option.to}>
            <Cmd to={option.to} className={s.choice}>
              <span className={s.choiceCmd}>{option.to}</span>
              <span className={s.dim}>{option.say}</span>
            </Cmd>
          </li>
        ))}
      </ul>
      {!entry.sincere && <Aside />}
    </>
  );
}

const FILLER = new Set(["about", "after", "every", "their", "there", "these", "thing", "things", "those", "where", "which", "whats", "while"]);

/** Commands whose name, aliases or summary share a word with what was asked. */
function nearby(words: string[]): string[] {
  if (words.length === 0) return [];
  const scored = VISIBLE.map((def) => {
    // a summary's small words ("what", "that", "your") say nothing about what a command is for
    const described = def.summary.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 4 && !FILLER.has(w));
    const vocabulary = [def.name, ...(def.aliases ?? []), ...described].filter((w) => w.length > 2);
    const score = words.filter((word) => vocabulary.some((v) => v === word || (word.length > 3 && (v.startsWith(word) || word.startsWith(v))))).length;
    return { name: def.name, score };
  });
  return scored
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c) => `/${c.name}`);
}

/**
 * Nothing on the site answers it: say so, in the personality's voice, and
 * point at what might. Instant: that, and the way out. Al dente: why. Slow-
 * cooked: and a few things that do work, so nobody leaves with nothing.
 */
export function FallbackView({ args }: ViewProps) {
  const { block, model } = useBlock();
  const related = nearby(args);
  return (
    <>
      <Lead>{pick(model.fallback, block.seed)}</Lead>
      <Depth min={1}>
        <P dim>{related.length > 0 ? model.fallbackNear : model.fallbackNone}</P>
      </Depth>
      <Next label="try">
        {related.map((command) => (
          <Cmd chip key={command} to={command} />
        ))}
        {related.length < 3 && !related.includes("/freeshit") && <Cmd chip to="/freeshit" />}
        {related.length < 2 && !related.includes("/coping") && <Cmd chip to="/coping" />}
        <Cmd chip to="/help" />
      </Next>
      <Depth min={2}>
        <Section label="questions that work">
          <ul className={s.plainList}>
            {ASK.map((q) => (
              <li key={q}>
                <Cmd to={q}>{q}</Cmd>
              </li>
            ))}
          </ul>
        </Section>
      </Depth>
    </>
  );
}

/** An unknown slash command or URL. `args[0]` is what was typed, `args[1]` the nearest command. */
export function NotFoundView({ args }: ViewProps) {
  const { model } = useBlock();
  const [typed, suggestion] = args;
  return (
    <>
      <Title kicker="error 404">command not found: {typed || "?"}</Title>
      {suggestion ? (
        <P>
          Did you mean <Cmd to={suggestion}>{suggestion}</Cmd>?
        </P>
      ) : (
        <P>{model.notFound}</P>
      )}
      <Next label="try">
        {suggestion && <Cmd chip to={suggestion} />}
        <Cmd chip to="/help" />
        <Cmd chip to="/freeshit" />
        <Cmd chip to="/home" />
      </Next>
    </>
  );
}

/** `ls`: the site as a directory listing. */
export function LsView() {
  return (
    <>
      <pre className={s.output}>
        {`drwxr-xr-x  freeshit/       ${String(projects.length).padStart(2)} ${projects.length === 1 ? "item" : "items"}
drwxr-xr-x  coping/
-rw-r--r--  about.txt
-rw-r--r--  contact.vcf
-rwx------  .secrets      permission denied`}
      </pre>
      <Next label="open">
        <Cmd chip to="/freeshit" />
        <Cmd chip to="/coping" />
        <Cmd chip to="/about" />
      </Next>
    </>
  );
}
