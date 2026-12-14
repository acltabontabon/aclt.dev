import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useMounted, useNow } from "@/skills/hooks";
import Signature from "../art/Signature";
import { useBlock, useTerminal } from "../context";
import { BOOT_LINES, moodLine, READY_LINE } from "../flavor/runtime";
import { Cmd } from "../present";
import { MENU, pickOf, pickSays } from "./welcome-menu";
import w from "./welcome.module.css";

/*
 * The welcome: after hours, and what there is to do here. No portrait, no
 * biography, no announcements (the person is /about, the releases live with
 * the software in /contraband). The bowl is the signature, the prompt is the
 * thing to use, and the menu under it says plainly what there is to do.
 *
 *                   ⠂⠄ ⠠⠂  steam off the broth
 *                  ( bowl )
 *           ✓ CrisGPT ready. the hour
 *                after hours.
 *     Useful things. Questionable experiments.
 *   [ › What are we cooking today?            ↵ ]
 *     the menu, two columns, and one unsolicited recommendation
 */

/**
 * One line of runtime: a few lines pass through it, then it settles on
 * "✓ CrisGPT ready." and, once the page is live, a word about the hour.
 */
function Boot() {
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
        {READY_LINE}
        {time && <span className={w.mood}> {moodLine(time)}</span>}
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
      <Signature className={w.signature} effort={prefs.effort} />
      <Boot />
      <Name id="welcome-title" className={w.name}>
        after hours<span>.</span>
      </Name>
      <p className={w.tagline}>Useful things. Questionable experiments.</p>
    </section>
  );
}

function Row({ to, say, children, label }: { to: string; say: string; children?: ReactNode; label?: string }) {
  return (
    <li>
      <Cmd to={to} className={w.item} label={`${label ?? say} (${to})`}>
        <span className={w.say}>
          {children}
          {say}
        </span>
        <span className={w.leader} aria-hidden="true" />
        <span className={w.cmd} aria-hidden="true">
          {to}
        </span>
      </Cmd>
    </li>
  );
}

/** The menu under the welcome's prompt. Only while the welcome is alone. */
export function WelcomeMenu() {
  const now = useNow(3_600_000);
  const pick = pickOf(now);
  return (
    <div className={w.foot}>
      <nav className={w.menu} aria-label="Things to try">
        <p className={w.or}>or, if typing feels like too much commitment</p>
        <ul>
          {MENU.map((row) => (
            <Row key={row.to} {...row} />
          ))}
          {pick && (
            // keyed by command: a new day's pick arrives with a short fade
            <Row key={pick.command} to={`/${pick.command}`} say={pickSays(pick)} label={`unsolicited recommendation: ${pickSays(pick)}`}>
              <span className={w.unsolicited}>unsolicited </span>
            </Row>
          )}
        </ul>
      </nav>
      {/* the one line on the welcome that isn't a bit */}
      <p className={w.sos}>
        Emergency in the Philippines? Call <a href="tel:911">911</a>. <Cmd to="/sos">More numbers, no joke: /sos</Cmd>
      </p>
    </div>
  );
}
