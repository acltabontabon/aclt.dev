import { useEffect, useRef, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Ext, Next } from "@/terminal/present";
import { removeStored, STORED, STORED_CHANGE } from "./lib/storage";
import { forgetOfflineCopy, hasOfflineCopy, OFFLINE_CHANGE } from "./sos/offline-copy";
import s from "./privacy.module.css";

const known = new Map(STORED.map((entry) => [entry.key, entry]));

function scan() {
  const found = [];
  const encoder = new TextEncoder();
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith("act.")) continue;
    const bytes = encoder.encode(localStorage.getItem(key) ?? "").length;
    found.push({ key, bytes, info: known.get(key) });
  }
  return found.sort((a, b) => a.key.localeCompare(b.key));
}

function size(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KiB`;
}

/** An entirely decorative surveillance department, staffed by one incompetent eye. */
function Seal() {
  const [peek, setPeek] = useState(false);
  return (
    <button type="button" className={s.seal} aria-label="Peek behind the redaction" aria-pressed={peek} onClick={() => setPeek(!peek)}>
      <svg viewBox="0 0 200 142" aria-hidden="true" stroke="currentColor" fill="none">
        <g transform="translate(100 68)">
          {Array.from({ length: 64 }, (_, i) => (
            <path key={i} transform={`rotate(${i * 5.625})`} d={`M0 -44v-${i % 4 === 0 ? 18 : i % 2 ? 6 : 12}`} opacity={i % 2 ? 0.38 : 0.8} />
          ))}
          <path fill="var(--bg)" strokeWidth="2" d="M-79 0Q0 -74 79 0Q0 74 -79 0Z" />
          <path d="M-67 -14Q0 -73 67 -14M-58 19Q0 65 58 19M-45 31Q0 61 45 31" />
          <circle r="33" /><circle r="29" strokeWidth="2" />
          <g className={s.iris}>
            {Array.from({ length: 48 }, (_, i) => (
              <path key={i} transform={`rotate(${i * 7.5})`} d={`M0 -15v-${i % 3 ? 11 : 7}`} />
            ))}
            <circle r="16" fill="currentColor" />
            <circle r="5" cx="-6" cy="-7" fill="var(--bg)" />
            <circle r="2" cx="4" cy="5" fill="var(--bg)" />
          </g>
          <path fill="currentColor" d="M-88 -9l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM88 -9l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" />
        </g>
      </svg>
      <span aria-hidden="true">{peek ? "nice try, HR" : "redacted"}</span>
    </button>
  );
}

function Inventory() {
  const { first } = useBlock();
  const Heading = first ? "h2" : "h3";
  const heading = useRef<HTMLHeadingElement>(null);
  const [items, setItems] = useState<ReturnType<typeof scan> | "blocked" | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const refresh = () => {
      try {
        setItems(scan());
      } catch {
        setItems("blocked");
      }
      setConfirm(false);
      setNotice("");
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(STORED_CHANGE, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(STORED_CHANGE, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const forget = (key?: string) => {
    setConfirm(false);
    try {
      // Recheck at the point of deletion, including writes from another tab.
      for (const item of scan()) if (!key || item.key === key) removeStored(item.key);
      const remaining = scan();
      setItems(remaining);
      setNotice(remaining.some((item) => !key || item.key === key)
        ? "Some data is still here. Check your browser’s site settings."
        : key ? "Entry deleted." : "Saved data deleted. The shredder sends its regards.");
    } catch {
      try {
        setItems(scan());
      } catch {
        setItems("blocked");
      }
      setNotice("Couldn’t finish deleting. Check your browser’s site settings.");
    }
    heading.current?.focus({ preventScroll: true });
  };

  return (
    <section>
      <div className={s.rule}>
        <Heading ref={heading} tabIndex={-1}>Local storage in this browser</Heading>
        {Array.isArray(items) && <span>{items.length} {items.length === 1 ? "entry" : "entries"} · {size(items.reduce((sum, item) => sum + item.bytes, 0))}</span>}
      </div>
      {items === "blocked" ? (
        <p>Browser storage is unavailable. Check site settings to inspect or delete saved data.</p>
      ) : items === null ? (
        <p>Checking local storage…<noscript> Enable JavaScript or use your browser’s site data settings to review saved entries.</noscript></p>
      ) : items.length === 0 ? (
        <p className={s.empty}><span aria-hidden="true">∅</span> No saved entries in local storage.</p>
      ) : (
        <>
          <Drawer items={items.map((i) => ({ key: i.key, label: i.info?.label ?? "Legacy entry", bytes: i.bytes }))} />
          <ul>
            {items.map(({ key, info, bytes }) => (
              <li key={key} className={s.row}>
                <div>
                  <div className={s.entry}>
                    <strong>{info?.label ?? "Legacy entry"}</strong>
                    <small>{info?.key ?? "act.*"} · {size(bytes)}</small>
                  </div>
                  <p>{info?.what ?? "An unrecognized entry from this site."}</p>
                </div>
                <button type="button" className={s.action} aria-label={`Forget ${info?.label ?? "legacy entry"}`} onClick={() => forget(key)}>forget</button>
              </li>
            ))}
          </ul>
          <div className={s.controls}>
            {confirm ? (
              <>
                <p>Delete all saved entries above? This can’t be undone. The work journal, transcript and offline directory stay.</p>
                <button type="button" className={s.action} onClick={() => setConfirm(false)}>cancel</button>
                <button type="button" className={s.remove} onClick={() => forget()}>yes, delete saved data</button>
              </>
            ) : (
              <button type="button" className={s.remove} onClick={() => setConfirm(true)}>forget all local storage</button>
            )}
          </div>
        </>
      )}
      <p role="status" className={s.notice}>{notice}</p>
      <details className={s.index}>
        <summary>What can get saved here?</summary>
        <p>These entries live in local storage until you or your browser clear them. Anyone using this browser profile can read them.</p>
        <dl>
          {STORED.map(({ key, what }) => <div key={key}><dt>{key}</dt><dd>{what}</dd></div>)}
        </dl>
      </details>
    </section>
  );
}

function OfflineCopy() {
  const [kept, setKept] = useState<boolean | null>();
  const [status, setStatus] = useState<"idle" | "busy" | "failed" | "removed">("idle");
  useEffect(() => {
    let request = 0;
    const check = async () => {
      const current = ++request;
      const present = await hasOfflineCopy();
      if (request === current) setKept(present);
    };
    check();
    window.addEventListener("focus", check);
    window.addEventListener(OFFLINE_CHANGE, check);
    return () => {
      request++;
      window.removeEventListener("focus", check);
      window.removeEventListener(OFFLINE_CHANGE, check);
    };
  }, []);
  const forget = async () => {
    setStatus("busy");
    const ok = await forgetOfflineCopy();
    window.dispatchEvent(new Event(OFFLINE_CHANGE));
    setStatus(ok ? "removed" : "failed");
  };
  if (!kept && kept !== null && status === "idle") return null;
  return (
    <div className={s.offline}>
      <p role="status">
        {status === "failed" || kept === null ? "Couldn’t verify the offline copy. Check site data in your browser." :
          kept ? "The /sos emergency directory is saved separately for offline use. Removing it means you’ll need a connection to load it again." :
          "Offline directory removed. Visiting /sos can save it again."}
      </p>
      {kept && <button type="button" className={s.action} disabled={status === "busy"} onClick={forget}>remove offline copy</button>}
    </div>
  );
}

export default function PrivacyView() {
  const { first } = useBlock();
  const Title = first ? "h1" : "h2";
  const Heading = first ? "h2" : "h3";
  return (
    <div className={s.page}>
      <header className={s.header}>
        <p className={s.kicker}>Bureau of Selective Amnesia</p>
        <Title>None of my business<span>.</span></Title>
        <Seal />
        <p className={s.intro}>Your salary, JSON and confessions to the duck stay in your browser. <strong>No&nbsp;accounts, analytics or tracking&nbsp;cookies.</strong></p>
      </header>

      <Inventory />
      <OfflineCopy />

      <section>
        <div className={s.rule}><Heading>The fine print, in human</Heading></div>
        <dl className={s.facts}>
          <div>
            <dt>In this tab</dt>
            <dd>CrisGPT matches commands locally. Prompts, JSON and duck notes stay in memory; thoughts parked in /focus stay in this tab until it closes. <Cmd to="/clear">/clear</Cmd> drops the transcript. Deleting saved entries leaves open tools and browser history alone. If the site is updated while a page is open, the tab’s session storage notes which version it reloaded into, so it never reloads in a loop: a file name, nothing about you.</dd>
          </div>
          <div>
            <dt>Shared devices</dt>
            <dd>Anyone using this browser profile can read saved data. That includes focus notes, decision groups and places you chose. Saving your salary is opt-in.</dd>
          </div>
          <div>
            <dt>Work journal</dt>
            <dd><Cmd to="/dsm">/dsm</Cmd> saves entries and their history separately in this browser’s IndexedDB. They aren’t encrypted by the site or synced. Clearing site data, private browsing or storage limits can erase them. A line you haven’t kept yet waits in this tab’s session storage and is gone when the tab closes. The fine print at the foot of /dsm backs up, restores, exports or erases the whole journal; an entry’s own “edit” deletes just that one. Copies and files are plain text and survive deletion.</dd>
          </div>
          <div>
            <dt>Greeting links</dt>
            <dd>Anyone with a /greet link can read the message after the #. Your browser keeps it in the tab’s history and leaves it out of the page request.</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>With permission, /sos matches your location on this device. It can save the public directory and maps for offline use. A shared message tells the recipient where you are. Opening the map link sends coordinates to Google.</dd>
          </div>
          <div>
            <dt>On the wire</dt>
            <dd><Ext href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection">GitHub Pages</Ext> serves the files and logs IP addresses for security. Project views can also ask api.github.com for public releases and repository details, without cookies, a referrer or your prompt. When part of a page can’t be downloaded, it asks aclt.dev’s own /build.json which version is live, the same way. If you give /escape a destination and a weather preference, it asks <Ext href="https://open-meteo.com/en/terms">Open-Meteo</Ext> for that place’s 16-day forecast whenever you have both: the place’s coordinates rounded to about a kilometre (or, for your own location, to about 11 km, worked out on this device and never stored), with no cookies, no referrer and nothing about your leave, salary, birthday or employer. For “staying home” it remembers only the nearest public weather record to the location you shared, never the position; “forget it” beside it, or clearing here, drops it. Its local holidays and disruption list are part of this site; only if you press “latest LRT-1 and LRT-2 notices” does it ask lrmc.ph and lrta.gov.ph for their latest posts, the same way, with nothing about you. It reads /payday’s rule and /sos’s chosen place on this device to save you typing them again; neither is sent anywhere.</dd>
          </div>
        </dl>
      </section>

      <Next>
        <Cmd chip to="/clear">clear this session</Cmd>
        <Cmd chip to="/coping">coping mechanisms</Cmd>
      </Next>
    </div>
  );
}

/**
 * What's stored, as a card-catalogue drawer: a compartment per entry, as wide
 * as its bytes, so where the space goes is plain. Labels only where they fit.
 */
function Drawer({ items }: { items: { key: string; label: string; bytes: number }[] }) {
  const total = items.reduce((sum, i) => sum + i.bytes, 0) || 1;
  const W = 300;
  const min = 3;
  const widths = items.map((i) => Math.max(min, (i.bytes / total) * (W - 4)));
  const scale = (W - 4) / widths.reduce((a, b) => a + b, 0);
  let x = 2;
  return (
    <svg className={s.drawer} viewBox={`0 0 ${W} 44`} aria-hidden="true">
      <rect className={s.drawerFront} x="0.5" y="0.5" width={W - 1} height="34" rx="2" />
      {items.map((i, n) => {
        const w = widths[n] * scale;
        const at = x;
        x += w;
        return (
          <g key={i.key}>
            <rect className={s.drawerCell} x={at} y="3" width={Math.max(1, w - 1.5)} height="29" />
            <rect className={s.drawerCard} x={at + 1.5} y={3 + 29 * 0.25} width={Math.max(0, w - 4.5)} height={29 * 0.75 - 1.5} />
            {w > i.label.length * 3.4 + 6 && (
              <text x={at + w / 2} y="21" textAnchor="middle">
                {i.label}
              </text>
            )}
          </g>
        );
      })}
      <rect className={s.drawerPull} x={W / 2 - 14} y="36" width="28" height="5" rx="2.5" />
    </svg>
  );
}
