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
        <Heading ref={heading} tabIndex={-1}>Saved in this browser</Heading>
        {Array.isArray(items) && <span>{items.length} {items.length === 1 ? "entry" : "entries"} · {size(items.reduce((sum, item) => sum + item.bytes, 0))}</span>}
      </div>
      {items === "blocked" ? (
        <p>Browser storage is unavailable. Check site settings to inspect or delete saved data.</p>
      ) : items === null ? (
        <p>Checking local storage…<noscript> Enable JavaScript or use your browser’s site data settings to review saved entries.</noscript></p>
      ) : items.length === 0 ? (
        <p className={s.empty}><span aria-hidden="true">∅</span> No saved entries. The filing cabinet is purely ornamental.</p>
      ) : (
        <>
          <ul>
            {items.map(({ key, info, bytes }) => (
              <li key={key} className={s.row}>
                <div>
                  <strong>{info?.label ?? "Legacy entry"}</strong>
                  <small>{info?.key ?? "act.*"} · {size(bytes)}</small>
                  <p>{info?.what ?? "An unrecognized entry from this site."}</p>
                </div>
                <button type="button" className={s.action} aria-label={`Forget ${info?.label ?? "legacy entry"}`} onClick={() => forget(key)}>forget</button>
              </li>
            ))}
          </ul>
          <div className={s.controls}>
            {confirm ? (
              <>
                <p>Delete all saved entries above? This can’t be undone. The transcript and offline directory stay.</p>
                <button type="button" className={s.action} onClick={() => setConfirm(false)}>cancel</button>
                <button type="button" className={s.remove} onClick={() => forget()}>yes, delete saved data</button>
              </>
            ) : (
              <button type="button" className={s.remove} onClick={() => setConfirm(true)}>forget all saved data</button>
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
        <div>
          <p className={s.kicker}>Bureau of Selective Amnesia</p>
          <Title>None of my business<span>.</span></Title>
        </div>
        <Seal />
        <p className={s.intro}>Your salary, your JSON and whatever the hell you told the duck stay in your browser. No accounts, analytics or tracking cookies.</p>
      </header>

      <Inventory />
      <OfflineCopy />

      <section>
        <div className={s.rule}><Heading>The fine print, in human</Heading></div>
        <dl className={s.facts}>
          <div>
            <dt>In this tab</dt>
            <dd>CrisGPT matches commands locally. Prompts, pasted JSON, regex tests and duck notes stay in memory. <Cmd to="/clear">/clear</Cmd> drops the transcript. Deleting saved data above leaves open tools and browser history alone.</dd>
          </div>
          <div>
            <dt>Shared devices</dt>
            <dd>Salary inputs are saved only if you opt in. Focus notes, recent decision groups and manually chosen places can stick around. Anyone using this browser profile can read saved data.</dd>
          </div>
          <div>
            <dt>Greeting links</dt>
            <dd>The message travels after the # in a /greet link. The browser leaves that part out of the page request and keeps a copy in the tab’s history. Anyone with the link can read it.</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>With permission, /sos matches coordinates on this device. It can cache the public directory and maps for offline use. Sharing a location message gives the recipient your position. Opening its map link sends coordinates to Google.</dd>
          </div>
          <div>
            <dt>On the wire</dt>
            <dd><Ext href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection">GitHub Pages</Ext> serves the files and logs IP addresses for security. Project views can also ask api.github.com for public releases and repository details, without cookies, a referrer or your prompt.</dd>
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
