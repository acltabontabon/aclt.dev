import { useEffect, useState, type CSSProperties } from "react";
import { useMounted, useNow } from "@/skills/hooks";
import Signature from "../art/Signature";
import { useBlock, useTerminal } from "../context";
import { modelOf } from "../flavor/models";
import { BOOT_LINES, moodLine, readyLine } from "../flavor/runtime";
import { Cmd } from "../present";
import { suggestionOf } from "./welcome-menu";
import w from "./welcome.module.css";

/*
 * The welcome: after hours, and what there is to do here. No portrait, no
 * biography, no announcements (the person is /about, the releases live with
 * the software in /contraband). The bowl is the signature, the prompt is the
 * thing to use. Under it, one suggestion a day, in the personality's words,
 * and the plain line about emergencies. Everything else is a question or a /
 * away: a returning visitor gets a clean page, a new one a place to start.
 *
 *                   ⠂⠄ ⠠⠂  steam off the broth
 *                  ( bowl )
 *           ✓ CrisGPT ready. the hour
 *                after hours.
 *     Useful things. Questionable experiments.
 *   [ › What are we cooking today?            ↵ ]
 *   CrisGPT ▾  \≋/ Al dente ▾              / commands
 *   today's questionable suggestion  work fewer days · · · /escape
 */

/**
 * One line of runtime: a few lines pass through it, then it settles on
 * "✓ CrisGPT ready." and, once the page is live, a word about the hour in
 * the personality's own voice. A new personality says its own line at once.
 */
function Boot() {
  const { prefs } = useTerminal();
  const model = modelOf(prefs.model);
  const mounted = useMounted();
  const now = useNow(30_000);
  const [lines, setLines] = useState(BOOT_LINES[0]);
  useEffect(() => setLines(BOOT_LINES[Math.floor(Math.random() * BOOT_LINES.length)]), []);
  const time = now === null ? null : new Date(now);
  return (
    <p className={w.boot} data-live={mounted || undefined}>
      {lines.map((line, i) => (
        <span key={`${i}-${line}`} className={w.bootPass} style={{ "--i": i } as CSSProperties} aria-hidden="true">
          {line}
        </span>
      ))}
      <span className={w.bootReady} style={{ "--i": lines.length } as CSSProperties}>
        {/* keyed by personality: a new one arrives with a short fade instead of a cut */}
        <span key={model.id} className={w.voice}>
          {readyLine(model.label)}
          {time && <span className={w.mood}> {moodLine(time, model)}</span>}
        </span>
      </span>
    </p>
  );
}

export function WelcomeView() {
  const { prefs } = useTerminal();
  const { first } = useBlock();
  const Name = first ? "h1" : "h2";
  return (
    <section className={w.welcome} aria-labelledby="welcome-title">
      <Signature className={w.signature} effort={prefs.effort} model={prefs.model} />
      <Boot />
      <Name id="welcome-title" className={w.name}>
        after hours<span>.</span>
      </Name>
      <p className={w.tagline}>Useful things. Questionable experiments.</p>
    </section>
  );
}

/**
 * Under the welcome's prompt, only while the welcome is alone: one
 * suggestion for today, and the line about emergencies, which is never a
 * suggestion and never a joke.
 */
export function WelcomeMenu() {
  const { prefs } = useTerminal();
  const model = modelOf(prefs.model);
  const now = useNow(3_600_000);
  const today = suggestionOf(now);
  return (
    <div className={w.foot}>
      <p>
        {/* keyed: a new day's suggestion, or a new voice, arrives with a short fade */}
        <Cmd key={`${today.command}-${model.id}`} to={`/${today.command}`} className={w.item}>
          <span className={w.say}>
            <span className={w.kicker}>{model.suggests} </span>
            {today.say[model.id]}
          </span>
          <span className={w.leader} aria-hidden="true" />{" "}
          <span className={w.cmd}>/{today.command}</span>
        </Cmd>
      </p>
      {/* the one line on the welcome that isn't a bit */}
      <footer className={w.sos}>
        Emergency in the Philippines? <span className={w.emergency}>Call <a href="tel:911">911</a>.</span> <Cmd to="/sos">More numbers, no joke: /sos</Cmd>
      </footer>
    </div>
  );
}
