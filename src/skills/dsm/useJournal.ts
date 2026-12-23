import { useCallback, useEffect, useRef, useState } from "react";
import { Conflict, transact, type Change } from "./store";
import type { Entry } from "./journal";

const updated = "act.dsm.changed";

export function useJournal() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ready, setReady] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const channel = useRef<BroadcastChannel | null>(null);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++sequence.current;
    try {
      const data = await transact();
      if (id !== sequence.current) return;
      setEntries(data);
      setReady(true);
    } catch {
      if (id === sequence.current) setReady(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    try {
      channel.current = new BroadcastChannel(updated);
      channel.current.onmessage = refresh;
    } catch { /* Focus and pageshow still refresh older browsers. */ }
    const events = ["pageshow", "focus", updated];
    events.forEach(event => window.addEventListener(event, refresh));
    return () => {
      channel.current?.close();
      channel.current = null;
      events.forEach(event => window.removeEventListener(event, refresh));
    };
  }, [refresh]);

  const save = useCallback(async (change: Change) => {
    setError("");
    try {
      await transact(change);
    } catch (reason) {
      setError(reason instanceof Conflict
        ? "The journal changed elsewhere. Nothing was overwritten. Check the latest entry before trying again."
        : "Couldn’t save. Check available space and site permissions, then try again.");
      void refresh();
      return false;
    }
    channel.current?.postMessage(null);
    window.dispatchEvent(new Event(updated));
    return true;
  }, [refresh]);

  return { entries, ready, error, refresh, save };
}
