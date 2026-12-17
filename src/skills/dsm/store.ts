import { isRecord } from "../lib/storage";
import { kinds, labels, type Entry, type Moment } from "./journal";

const version = 1;
const database = "act.dsm";
const table = "entries";
const entryId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function backup(entries: Entry[]) {
  return JSON.stringify({ version, entries });
}

function validMoment(m: unknown): m is Moment {
  if (!isRecord(m) || Object.keys(m).length !== 5 ||
      typeof m.state !== "string" || !Object.hasOwn(labels, m.state) ||
      typeof m.text !== "string" || !m.text.trim() ||
      typeof m.day !== "number" || !Number.isSafeInteger(m.day) ||
      typeof m.at !== "number" || !Number.isSafeInteger(m.at) || m.at < 0 || m.at > 253402214399999 ||
      typeof m.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(m.time)) return false;
  const [h, min] = m.time.split(":").map(Number);
  // A local date and clock must be possible at this instant (UTC−12 to UTC+14).
  const offset = m.day * 1440 + h * 60 + min - Math.floor(m.at / 60000);
  return offset >= -720 && offset <= 840;
}

export function restore(json: string): Entry[] | null {
  try {
    const data: unknown = JSON.parse(json);
    if (!isRecord(data) || data.version !== version || !Array.isArray(data.entries) || Object.keys(data).length !== 2) return null;
    const seen = new Set<string>();
    for (const item of data.entries) {
      if (!isRecord(item) || Object.keys(item).length !== 2 ||
          typeof item.id !== "string" || !entryId.test(item.id) || seen.has(item.id) ||
          !Array.isArray(item.history) || !item.history.length || !item.history.every(validMoment) ||
          !(kinds as readonly string[]).includes(item.history[0].state)) return null;
      seen.add(item.id);
    }
    return data.entries;
  } catch {
    return null;
  }
}

export type Change =
  | { add: Entry | Entry[] }
  | { before: Entry; after: Entry | null }
  | { snapshot: Entry[]; replace: Entry[] };

export class Conflict extends Error {}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, version);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(table, { keyPath: "id" });
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Database blocked"));
    };
    request.onsuccess = () => {
      if (blocked) return request.result.close();
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

// Check the exact records the user saw inside the same transaction as the write.
// An unrelated insert in another tab is safe. A stale edit, restore or wipe isn't.
export async function transact(change?: Change): Promise<Entry[]> {
  const db = await open();
  try {
    return await new Promise<Entry[]>((resolve, reject) => {
      const tx = db.transaction(table, change ? "readwrite" : "readonly");
      const store = tx.objectStore(table);
      let rows: Entry[] = [];
      let conflict = false;
      tx.onabort = () => reject(conflict ? new Conflict() : tx.error);
      tx.oncomplete = () => resolve(rows);
      if (!change) {
        const request = store.getAll();
        request.onsuccess = () => { rows = request.result; };
        return;
      }
      if ("add" in change) {
        // A pasted list is one transaction and triggers one journal refresh.
        try {
          for (const entry of Array.isArray(change.add) ? change.add : [change.add]) store.add(entry);
        } catch (error) {
          tx.abort();
          reject(error);
        }
        return;
      }
      const request = "snapshot" in change ? store.getAll() : store.get(change.before.id);
      request.onsuccess = () => {
        const expected = "snapshot" in change ? change.snapshot : change.before;
        if (JSON.stringify(request.result) !== JSON.stringify(expected)) {
          conflict = true;
          tx.abort();
          return;
        }
        if ("snapshot" in change) {
          store.clear();
          for (const entry of change.replace) store.add(entry);
        } else if (change.after) store.put(change.after);
        else store.delete(change.before.id);
      };
    });
  } finally {
    db.close();
  }
}
