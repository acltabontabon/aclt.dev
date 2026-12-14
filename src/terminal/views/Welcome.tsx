import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { latestShipped } from "@/github/facts";
import { useGithub } from "@/github/state";
import { useMounted, useNow } from "@/skills/hooks";
import SteamRising from "../art/SteamRising";
import { REPO_NAMES, projectOf } from "../content";
import { useBlock, useTerminal } from "../context";
import { BOOT_LINES, hoursLine, READY_LINE } from "../flavor/runtime";
import { Cmd } from "../present";
import { Version } from "./github";
import { day } from "./release-facts";
import { LAST, MENU, pickOf, pickSays } from "./welcome-menu";
import w from "./welcome.module.css";

/*
 * The welcome: after hours, and what there is to do here. No portrait, no
 * biography (that is /about): the identity is the steam coming off the prompt,
 * the prompt is the thing to use, and the menu under it says plainly what
 * there is to do.
 *
 *                 ⠂⠄  ⠠⠂ ⠄ steam, leaning
 *           ✓ CrisGPT ready. the hour
 *                after hours.
 *     Useful things. Questionable experiments.
 *   [ › What are we cooking today?            ↵ ]
 *     the menu, two columns, with today's pick
 *     latest release, one quiet line
 */

/**
 * One line of runtime: a few lines pass through it, then it settles on
 * "✓ CrisGPT ready." and, once the page is live, the visitor's own hour.
 */
function Boot() {
  const mounted = useMounted();
  const now = useNow(30_000);
  const [lines, setLines] = useState(BOOT_LINES[0]);
  useEffect(() => setLines(BOOT_LINES[Math.floor(Math.random() * BOOT_LINES.length)]), []);
  const time = now === null ? null : new Date(now);
  return (
    <p className={w.boot} data-live={mounted || undefined} data-quiet>
      {lines.map((line, i) => (
        <span key={`${i}-${line}`} className={w.bootPass} style={{ "--i": i } as CSSProperties} aria-hidden="true">
          {line}
        </span>
      ))}
      <span className={w.bootReady} style={{ "--i": lines.length } as CSSProperties}>
        {READY_LINE}
        {time && (
          <span className={w.hours}>
            {" "}
            <time dateTime={time.toISOString()}>{time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).toLowerCase()}</time>{" "}
            here. {hoursLine(time.getHours())}
          </span>
        )}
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
      <SteamRising className={w.steam} effort={prefs.effort} />
      <Boot />
      <Name id="welcome-title" className={w.name} data-quiet>
        after hours<span>.</span>
      </Name>
      <p className={w.tagline} data-quiet>
        Useful things. Questionable experiments.
      </p>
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

/** The menu under the welcome's prompt, and the newest release under that. Only while the welcome is alone. */
export function WelcomeMenu() {
  const now = useNow(3_600_000);
  const pick = pickOf(now);
  return (
    <div className={w.foot}>
      <nav className={w.menu} aria-label="Things to try">
        <div className={w.head}>
          <p className={w.or}>or start with one of these</p>
          <Fresh />
        </div>
        <ul>
          {MENU.map((row) => (
            <Row key={row.to} {...row} />
          ))}
          {pick && (
            // keyed by command: a new day's pick arrives with a short fade
            <Row key={pick.command} to={`/${pick.command}`} say={pickSays(pick)} label={`today: ${pickSays(pick)}`}>
              <span className={w.today}>today </span>
            </Row>
          )}
          <Row {...LAST} />
        </ul>
      </nav>
    </div>
  );
}

/**
 * The most recent stable release across the Garage, from GitHub: one quiet
 * line under the menu. The story and where the facts came from are in the
 * project's own answer, one click away.
 */
function Fresh() {
  const { facts } = useGithub();
  const shipped = latestShipped(facts, REPO_NAMES);
  const entry = shipped && projectOf(shipped.repo);
  if (!shipped || !entry) return null;
  return (
    <p className={w.fresh}>
      <Cmd
        to={`/projects ${entry.slug}`}
        className={w.freshLink}
        label={`Latest release: ${entry.meta.title} ${shipped.release.version}, ${day(shipped.release.publishedAt)}`}
      >
        <span className={w.freshNote}>latest release</span> <span className={w.freshName}>{entry.meta.title}</span>{" "}
        <span key={shipped.release.tag} className={w.freshVersion}>
          <Version release={shipped.release} plain />
        </span>
        <span className={w.freshNote}> · {day(shipped.release.publishedAt)}</span>
      </Cmd>
    </p>
  );
}
