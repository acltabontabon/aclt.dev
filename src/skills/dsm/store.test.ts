import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { move, record, type Entry } from "./journal";
import { backup, Conflict, restore, transact } from "./store";

const create = (): Entry => ({ id: crypto.randomUUID(), history: [record("next", "Review SKU-12")] });

beforeEach(() => { vi.stubGlobal("indexedDB", new IDBFactory()); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("retains rapid concurrent additions across connections and rejects stale edits and deletions", async () => {
  const entries = Array.from({ length: 20 }, create);
  await Promise.all(entries.map(add => transact({ add })));
  const snapshot = await transact();
  expect(snapshot).toHaveLength(20);
  const before = snapshot[0];
  const after = move(before, "done");
  await transact({ before, after });
  await expect(transact({ before, after: null })).rejects.toBeInstanceOf(Conflict);
  await expect(transact({ snapshot, replace: [] })).rejects.toBeInstanceOf(Conflict);
  expect((await transact())[0]).toEqual(after);
  await transact({ before: after, after: null });
  expect(await transact()).toHaveLength(19);
});

it("round trips a backup, clears and restores atomically, including a failed replacement", async () => {
  const add = move(create(), "blocked");
  await transact({ add });
  const snapshot = await transact();
  const saved = restore(backup(snapshot))!;
  expect(saved).toEqual([add]);
  await expect(transact({ snapshot, replace: [add, add] })).rejects.toBeTruthy();
  expect(await transact()).toEqual(saved);
  await transact({ snapshot, replace: [] });
  expect(await transact()).toEqual([]);
  await transact({ snapshot: [], replace: saved });
  expect(await transact()).toEqual(saved);
});

it("rejects malformed data, foreign versions, extra fields, empty histories and invalid timestamps", () => {
  const entry = create();
  const m = entry.history[0];
  for (const bad of ["{", "null", '{"version":2,"entries":[]}', backup([entry, entry]),
    backup([{ ...entry, history: [] }]), backup([{ ...entry, id: "__proto__" }]),
    ...[{ text: " " }, { day: 1 }, { time: "24:00" }, { at: Infinity }, { state: "constructor" }, { html: true }].map(patch =>
      JSON.stringify({version: 1, entries: [{ ...entry, history: [{ ...m, ...patch }] }]}))]) {
    expect(restore(bad)).toBeNull();
  }
});

it("propagates denied access and quota failures without turning them into an empty journal", async () => {
  vi.stubGlobal("indexedDB", undefined);
  await expect(transact()).rejects.toBeDefined();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.spyOn(IDBObjectStore.prototype, "add").mockImplementationOnce(() => { throw new DOMException("Full", "QuotaExceededError"); });
  await expect(transact({ add: create() })).rejects.toMatchObject({ name: "QuotaExceededError" });
});

it("never saves half a pasted list when one addition fails", async () => {
  const existing = create();
  await transact({ add: existing });
  await expect(transact({ add: [create(), existing] })).rejects.toBeDefined();
  expect(await transact()).toEqual([existing]);
});
