import { useRef, useState } from "react";
import { Cmd } from "@/terminal/present";
import { download } from "../hooks";
import { recap, type Entry, type Row } from "./journal";
import { backup, restore, type Change } from "./store";
import s from "./journal.module.css";

export default function Data({ entries, rows, ready, save }: {
  entries: Entry[]; rows: Row[]; ready: boolean; save: (change: Change) => Promise<boolean>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ snapshot: Entry[]; replace: Entry[] }>();
  const [message, setMessage] = useState("");

  const load = async (file: File) => {
    setMessage("");
    try {
      const replace = restore(await file.text());
      if (!replace?.length) {
        setMessage("Invalid, empty or unsupported backup. Nothing changed.");
        return;
      }
      setPending({ snapshot: entries, replace });
    } catch {
      setMessage("Couldn’t read that file. Nothing changed.");
    }
  };
  return <footer className={s.footer}>
    <details onToggle={e => { if (!e.currentTarget.open) { setPending(undefined); setMessage(""); } }}>
      <summary>Journal data</summary>
      <p>Only in this browser. No sync or encryption. Clearing site data can erase your journal. Keep backups somewhere private.</p>
      {pending ? <div className={s.tools}>
        <p>{pending.replace.length ? `Replace the whole journal with ${pending.replace.length} backed-up entries?` : "Permanently delete every entry and its history?"} This can’t be undone.</p>
        <button onClick={() => setPending(undefined)}>Cancel</button>
        <button className={s.danger} disabled={!ready} onClick={async () => {
          const ok = await save(pending);
          setPending(undefined);
          setMessage(ok ? pending.replace.length ? "Journal restored." : "Journal deleted." : "No changes made.");
        }}>{pending.replace.length ? "Replace journal" : "Delete permanently"}</button>
      </div> : <div className={s.tools}>
        <button disabled={!entries.length} onClick={() => download("journal.json", backup(entries), "application/json")}>Back up JSON ↓</button>
        <button disabled={!ready} onClick={() => input.current?.click()}>Restore JSON ↑</button>
        <input ref={input} type="file" accept=".json,application/json" hidden onChange={e => {
          const file = e.target.files?.[0];
          if (file) void load(file);
          e.target.value = "";
        }} />
        <button disabled={!entries.length} onClick={() => download("journal.txt", recap(rows))}>Export text ↓</button>
        <button className={s.danger} disabled={!ready || !entries.length} onClick={() => {
          setMessage("");
          setPending({ snapshot: entries, replace: [] });
        }}>Delete journal</button>
      </div>}
      <span role="status">{message}</span>
    </details>
    <Cmd to="/privacy">Browser only · Privacy ↗</Cmd>
  </footer>;
}
