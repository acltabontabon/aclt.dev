import { useRef, useState } from "react";
import { Cmd } from "@/terminal/present";
import { download } from "../hooks";
import { fromDay } from "../lib/days";
import { journalText, merge, type Entry } from "./journal";
import { backup, restore, type Change } from "./store";
import s from "./journal.module.css";

type Pending =
  | { kind: "restore"; snapshot: Entry[]; backup: Entry[]; added: number }
  | { kind: "erase"; snapshot: Entry[] };

/**
 * The fine print at the foot of the journal: where it lives, and the few
 * things to do with all of it. Anything that replaces or deletes the journal
 * asks first, in words, and says what it will do.
 */
export function Data({ entries, ready, save, today }: {
  entries: Entry[];
  ready: boolean;
  save: (change: Change) => Promise<boolean>;
  today: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending>();
  const [message, setMessage] = useState("");
  const stamp = fromDay(today);

  const load = async (file: File) => {
    setMessage("");
    try {
      const restored = restore(await file.text());
      if (!restored?.length) {
        setMessage("That isn’t a journal backup this page can read, or it’s empty. Nothing changed.");
        return;
      }
      setPending({ kind: "restore", snapshot: entries, backup: restored, added: merge(entries, restored).added });
    } catch {
      setMessage("Couldn’t read that file. Nothing changed.");
    }
  };
  const apply = async (replace: Entry[], done: string) => {
    if (!pending) return;
    const ok = await save({ snapshot: pending.snapshot, replace });
    setPending(undefined);
    setMessage(ok ? done : "Nothing changed.");
  };

  return <footer className={s.foot}>
    <p className={s.fine}>
      <span>Kept only in this browser, unencrypted. Clearing site data erases it.</span>
      <span className={s.files}>
        {entries.length > 0 && <button type="button" onClick={() => download(`journal-${stamp}.json`, backup(entries), "application/json")}>back up</button>}
        <button type="button" disabled={!ready} onClick={() => input.current?.click()}>restore{entries.length ? "" : " a backup"}</button>
        {entries.length > 0 && <>
          <button type="button" onClick={() => download(`journal-${stamp}.txt`, journalText(entries))}>export text</button>
          <button type="button" className={s.quietDanger} disabled={!ready}
            onClick={() => { setMessage(""); setPending({ kind: "erase", snapshot: entries }); }}>erase…</button>
        </>}
        <Cmd to="/privacy">privacy</Cmd>
      </span>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={e => {
        const file = e.target.files?.[0];
        if (file) void load(file);
        e.target.value = "";
      }} />
    </p>
    {pending?.kind === "restore" && <div className={s.confirm} role="group" aria-label="Restore a backup">
      <p>{pending.added === 0 ? `Everything in the backup (${count(pending.backup.length)}) is already in this journal.`
        : pending.added === pending.backup.length ? `The backup holds ${count(pending.added)}, none of them in this journal yet.`
        : `The backup holds ${count(pending.backup.length)}; ${pending.added} of them ${pending.added === 1 ? "isn’t" : "aren’t"} in this journal.`}</p>
      <p>
        <button type="button" className={s.primary} disabled={!ready || !pending.added}
          onClick={() => apply(merge(pending.snapshot, pending.backup).entries, `Added ${count(pending.added)} from the backup.`)}>
          add what’s missing
        </button>
        <button type="button" className={s.danger} disabled={!ready}
          onClick={() => apply(pending.backup, "Journal replaced with the backup.")}>
          replace everything{pending.snapshot.length ? ` (${count(pending.snapshot.length)} here now)` : ""}
        </button>
        <button type="button" onClick={() => setPending(undefined)}>cancel</button>
      </p>
    </div>}
    {pending?.kind === "erase" && <div className={s.confirm} role="group" aria-label="Erase the journal">
      <p>Erase {pending.snapshot.length === 1 ? "the 1 entry and its" : `all ${count(pending.snapshot.length)} and their`} history from this browser? There is no undo. A backup first is a good idea.</p>
      <p>
        <button type="button" onClick={() => download(`journal-${stamp}.json`, backup(pending.snapshot), "application/json")}>back up first</button>
        <button type="button" className={s.danger} disabled={!ready} onClick={() => apply([], "Journal erased.")}>erase the journal</button>
        <button type="button" onClick={() => setPending(undefined)}>keep it</button>
      </p>
    </div>}
    <p role="status" className={s.status}>{message}</p>
  </footer>;
}

function count(n: number) {
  return n === 1 ? "1 entry" : `${n} entries`;
}
