import { useEffect, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import { STORED } from "./lib/storage";
import { forgetOfflineCopy, hasOfflineCopy } from "./sos/offline-copy";
import { Button, Note, Toolbar } from "./ui";
import k from "./skills.module.css";

interface Entry {
  key: string;
  label: string;
  what: string;
  bytes: number;
}

function scan(): Entry[] {
  const known = new Map(STORED.map((s) => [s.key, s]));
  const found: Entry[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith("act.")) continue;
    const info = known.get(key);
    found.push({ key, label: info?.label ?? "Unknown", what: info?.what ?? "Something an older version of this site left behind.", bytes: (localStorage.getItem(key) ?? "").length });
  }
  return found.sort((a, b) => a.key.localeCompare(b.key));
}

/** /privacy: everything this site keeps in the browser, and a way to clear it. */
export default function PrivacyView() {
  const { depth } = useBlock();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    try {
      setEntries(scan());
    } catch {
      setEntries([]);
    }
  }, []);

  const clear = (key?: string) => {
    // what is there now, not what was there when this block was drawn: a tool used since has kept things too
    try {
      for (const entry of scan()) if (!key || entry.key === key) localStorage.removeItem(entry.key);
      setEntries(scan());
    } catch {
      setEntries([]);
    }
    if (!key) setCleared(true);
  };

  return (
    <>
      <div>
        <p className={k.banner}>WHAT THIS BROWSER REMEMBERS</p>
        <p className={k.muted}>No accounts. No analytics. No cookies. No backend of mine that knows you were here.</p>
      </div>

      <Section label="kept in this browser" meta={entries ? `${entries.length} item${entries.length === 1 ? "" : "s"}` : undefined}>
        {entries === null ? (
          <P dim>Looking…</P>
        ) : entries.length === 0 ? (
          <P dim>{cleared ? "Cleared. This browser now remembers nothing about this site." : "Nothing. This browser remembers nothing about this site."}</P>
        ) : (
          <ul className={k.catalog}>
            {entries.map((entry) => (
              <li key={entry.key} className={k.entry}>
                <span className={k.mono}>{entry.key}</span>
                <span>
                  <span className={k.name}>{entry.label}</span> <span className={k.muted}>· {entry.bytes} bytes</span>
                  <br />
                  <span className={k.entryWhat}>{entry.what}</span>{" "}
                  <button type="button" className={k.accent} onClick={() => clear(entry.key)}>
                    forget
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {entries && entries.length > 0 && (
          <Toolbar>
            <Button primary onClick={() => clear()}>
              forget everything
            </Button>
          </Toolbar>
        )}
      </Section>

      <OfflineCopy />

      <Section label="never kept">
        <ul className={k.catalog}>
          <li>JSON you paste, tokens you decode, text you diff or hash, regex test strings.</li>
          <li>Greeting names and messages. A greeting lives only inside its link, after the #, which browsers never send to a server.</li>
          <li>Rubber duck notes, decision matrices, anything else typed into a coping mechanism. (The exceptions are the focus intention, because a session outlives a refresh, and /capitalism's amounts, only when you tick "Remember on this device".)</li>
          <li>Your location in /sos. It is worked out on your device, used for the message you choose to send, and dropped when you leave the page.</li>
          <li>What you type into the prompt. The session history is in memory and gone when you close the tab.</li>
        </ul>
      </Section>

      <Section label="talks to">
        <ul className={k.catalog}>
          <li>
            <span className={k.mono}>api.github.com</span>, for the public release facts of what's in /contraband: at most every six hours,
            only while you look at them, without cookies or a referrer. Nothing you type is part of these requests.
          </li>
          <li>Nothing else. The coping mechanisms run here, in this tab. A map link in a /sos message is only followed if you or the person you send it to opens it.</li>
        </ul>
      </Section>

      {depth >= 1 && (
        <Note>
          Everything here runs in your browser. The site is static files; like any web host, the host sees ordinary requests for those files. What you
          paste into a tool, and the messages you write, are never part of one.
        </Note>
      )}

      <Next>
        <Cmd chip to="/coping">
          coping mechanisms
        </Cmd>
        <Cmd chip to="/clear">
          clear this session
        </Cmd>
      </Next>
    </>
  );
}

/** The /sos offline copy: public files only, kept by its own service worker. */
function OfflineCopy() {
  const [kept, setKept] = useState<boolean | null>(null);
  useEffect(() => {
    hasOfflineCopy().then(setKept);
  }, []);
  if (!kept) return null;
  return (
    <Section label="kept for offline use">
      <ul className={k.catalog}>
        <li className={k.entry}>
          <span className={k.mono}>/sos</span>
          <span>
            <span className={k.name}>No Joke, offline</span>
            <br />
            <span className={k.entryWhat}>A copy of the emergency numbers page and the files it needs, so it opens without a connection. Nothing about you.</span>{" "}
            <button type="button" className={k.accent} onClick={() => forgetOfflineCopy().then(() => hasOfflineCopy().then(setKept))}>
              forget
            </button>
          </span>
        </li>
      </ul>
    </Section>
  );
}
