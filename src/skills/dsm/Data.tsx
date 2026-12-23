import { useEffect, useRef, useState } from "react";
import { Cmd } from "@/terminal/present";
import { download } from "../hooks";
import { fromDay } from "../lib/days";
import { journalText, merge, type Entry } from "./journal";
import { mayForget } from "./local";
import { backup, restore, type Change } from "./store";
import s from "./journal.module.css";

type Pending =
  | { kind: "restore" | "replace"; snapshot: Entry[]; backup: Entry[]; added: number; updated: number }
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
  const [forgets, setForgets] = useState(false);
  useEffect(() => {
    let live = true;
    void mayForget().then(may => live && setForgets(may));
    return () => { live = false; };
  }, [entries.length]);

  const load = async (file: File) => {
    setMessage("");
    try {
      const restored = restore(await file.text());
      if (!restored?.length) {
        setMessage("That isn’t a journal backup this page can read, or it’s empty. Nothing changed.");
        return;
      }
      const { added, updated } = merge(entries, restored);
      setPending({ kind: "restore", snapshot: entries, backup: restored, added, updated });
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
      <span>Kept only in this browser, unencrypted. Clearing site data erases it{forgets && entries.length > 0
        ? ", and this browser may do that by itself after a week without a visit. Back it up now and then." : "."}</span>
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
      <p>{found(pending)}</p>
      <p>
        <button type="button" className={s.primary} disabled={!ready || !(pending.added || pending.updated)}
          onClick={() => apply(merge(pending.snapshot, pending.backup).entries, brought(pending))}>
          {pending.snapshot.length ? "add what’s missing" : "restore it"}
        </button>
        {pending.snapshot.length > 0 && <button type="button" className={s.quietDanger} disabled={!ready}
          onClick={() => setPending({ ...pending, kind: "replace" })}>replace everything…</button>}
        <button type="button" onClick={() => setPending(undefined)}>cancel</button>
      </p>
    </div>}
    {pending?.kind === "replace" && <div className={s.confirm} role="group" aria-label="Replace the journal">
      <p>Delete {pending.snapshot.length === 1 ? "the 1 entry" : `all ${count(pending.snapshot.length)}`} here now and put the backup’s {pending.backup.length} in their place? There is no undo.</p>
      <p>
        <button type="button" onClick={() => download(`journal-${stamp}.json`, backup(pending.snapshot), "application/json")}>back up first</button>
        <button type="button" className={s.danger} disabled={!ready} onClick={() => apply(pending.backup, "Journal replaced with the backup.")}>replace the journal</button>
        <button type="button" onClick={() => setPending({ ...pending, kind: "restore" })}>keep it</button>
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

type Restoring = { backup: Entry[]; added: number; updated: number };

/** What a backup has that this journal doesn't. */
function found({ backup, added, updated }: Restoring) {
  const total = count(backup.length);
  if (!added && !updated) return `Everything in the backup (${total}) is already in this journal.`;
  if (added === backup.length) return `The backup holds ${total}, none of them in this journal yet.`;
  const missing = added ? `${added} of them ${added === 1 ? "isn’t" : "aren’t"} in this journal` : "";
  const moved = updated ? `${updated} ${updated === 1 ? "has" : "have"} news this journal doesn’t` : "";
  return `The backup holds ${total}; ${[missing, moved].filter(Boolean).join(", and ")}.`;
}

function brought({ added, updated }: Restoring) {
  const parts = [added ? `Added ${count(added)}` : "", updated ? `${added ? "updated" : "Updated"} ${count(updated)}` : ""].filter(Boolean);
  return `${parts.join(" and ")} from the backup.`;
}

function count(n: number) {
  return n === 1 ? "1 entry" : `${n} entries`;
}
