// @vitest-environment jsdom
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TerminalContext } from "@/terminal/context";
import View from "./View";
import { transact } from "./store";
import { record } from "./journal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLElement;

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  sessionStorage.clear();
  localStorage.clear();
  host = document.createElement("article");
  host.dataset.last = "true";
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function settle() {
  // A write commits, then the journal refreshes on its own notification.
  await act(async () => { await transact(); await transact(); });
}
async function mount(args: string[] = []) {
  await act(async () => root.render(
    <TerminalContext.Provider value={{ hrefFor: () => "/privacy" } as never}><View command="dsm" args={args} /></TerminalContext.Provider>
  ));
  await settle();
}
function type(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const field = () => host.querySelector<HTMLTextAreaElement>('textarea[aria-label="New journal entry"]')!;
function press(el: Element, key: string, options?: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  act(() => { el.dispatchEvent(event); });
  return event.defaultPrevented;
}
const enter = (options?: KeyboardEventInit) => press(field(), "Enter", options);
function click(text: string, index = 0) {
  const buttons = [...host.querySelectorAll("button")].filter(el =>
    el.textContent?.trim() === text || el.getAttribute("aria-label") === text);
  expect(buttons[index], text).toBeDefined();
  act(() => buttons[index].click());
}
const kept = async () => (await transact()).map(e => e.history.map(m => [m.state, m.text]));

it("keeps consecutive thoughts as done by default, reads shorthand, and renders only plain text", async () => {
  await mount();
  expect(document.activeElement).toBe(field());
  const text = '<img src="x">\n' + "a".repeat(10000);
  type(field(), text);
  expect(enter({ shiftKey: true })).toBe(false);
  expect(enter({ isComposing: true })).toBe(false);
  expect(enter()).toBe(true);
  expect(field().value).toBe("");
  type(field(), "! Waiting for infrastructure access");
  enter();
  type(field(), "/clear");
  enter();
  await settle();
  expect(host.querySelector("img")).toBeNull();
  expect(host.textContent).toContain(text);
  expect((await kept()).sort()).toEqual([
    [["blocked", "Waiting for infrastructure access"]], [["done", "/clear"]], [["done", text]],
  ].sort());
  expect(window.location.href).not.toContain("clear");
});

it("keeps an unsaved draft across a remount, and a pasted list as separate entries when asked", async () => {
  await mount();
  type(field(), "Half a thought");
  await act(async () => root.render(null));
  await mount();
  expect(field().value).toBe("Half a thought");
  type(field(), "- Reviewed PAY-2260\n- > Pair with Mika");
  click("keep as 2 entries Ctrl+↵");
  await settle();
  expect((await kept()).sort()).toEqual([[["done", "Reviewed PAY-2260"]], [["next", "Pair with Mika"]]].sort());
  expect(sessionStorage.getItem("act.dsm.draft")).toBeNull();
});

it("finishes a plan, edits it, and deletes only after a second question", async () => {
  await mount();
  type(field(), "> Deploy SKU-12");
  enter();
  await settle();
  click("done");
  await settle();
  expect((await transact())[0].history.at(-1)?.state).toBe("done");
  click("Edit “Deploy SKU-12”");
  type(host.querySelector('textarea[aria-label="Edit entry"]')!, "Deployed SKU-12");
  press(host.querySelector('textarea[aria-label="Edit entry"]')!, "Enter");
  await settle();
  expect((await transact())[0].history.at(-1)?.text).toBe("Deployed SKU-12");
  click("Edit “Deployed SKU-12”");
  click("delete…");
  expect(await transact()).toHaveLength(1);
  click("delete");
  await settle();
  expect(await transact()).toHaveLength(0);
});

it("keeps failed captures recoverable without overwriting the next draft", async () => {
  await mount();
  vi.spyOn(IDBObjectStore.prototype, "add").mockImplementationOnce(() => { throw new DOMException("Full", "QuotaExceededError"); });
  type(field(), "Keep me");
  enter();
  type(field(), "Next draft");
  await settle();
  expect(host.textContent).toContain("not saved yet");
  expect(host.querySelector("[role=alert]")?.textContent).toContain("Couldn’t save");
  click("retry");
  await settle();
  expect(field().value).toBe("Next draft");
  expect(await kept()).toEqual([[["done", "Keep me"]]]);
});

it("keeps an entry that couldn't be saved across a reload, and saves it as soon as it can", async () => {
  await mount();
  vi.spyOn(IDBObjectStore.prototype, "add").mockImplementationOnce(() => { throw new DOMException("Full", "QuotaExceededError"); });
  type(field(), "Keep me too");
  enter();
  await settle();
  expect(host.textContent).toContain("not saved yet");
  await act(async () => root.render(null));
  expect(await kept()).toEqual([]);
  await mount();
  await settle();
  expect(await kept()).toEqual([[["done", "Keep me too"]]]);
  expect(host.textContent).not.toContain("not saved yet");
  expect(sessionStorage.getItem("act.dsm.unsaved")).toBeNull();
});

const rewording = () => host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Edit entry"]');

it("keeps a rewrite in progress through another view and a reload, and drops it when cancelled", async () => {
  await mount();
  type(field(), "Fixed the login");
  enter();
  await settle();
  click("Edit “Fixed the login”");
  type(rewording()!, "Fixed the login, and wrote down how");
  click("Stand-up");
  expect(rewording()).toBeNull();
  click("Today");
  expect(rewording()?.value).toBe("Fixed the login, and wrote down how");
  await act(async () => root.render(null));
  await mount();
  expect(rewording()?.value).toBe("Fixed the login, and wrote down how");
  // it isn't given the cursor: the writing line is what a page opens on
  expect(document.activeElement).toBe(field());
  press(rewording()!, "Escape");
  expect(rewording()).toBeNull();
  expect(sessionStorage.getItem("act.dsm.rewrites")).toBeNull();
  expect(await kept()).toEqual([[["done", "Fixed the login"]]]);
});

it("doesn't turn the page at midnight under a rewrite", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 23, 23, 58) });
  try {
    await mount();
    type(field(), "Deployed at last");
    enter();
    await settle();
    click("Edit “Deployed at last”");
    const open = rewording()!;
    type(open, "Deployed at last, without anyone noticing");
    vi.setSystemTime(new Date(2026, 11, 24, 0, 3));
    await act(async () => window.dispatchEvent(new Event("focus")));
    await settle();
    expect(host.textContent).toContain("Thursday 24 December 2026");
    // the very same field, with its words and its cursor
    expect(rewording()).toBe(open);
    press(open, "Enter");
    await settle();
    expect(rewording()).toBeNull();
    expect(host.querySelectorAll("[aria-label='Today’s entries'] li")).toHaveLength(0);
    expect((await transact())[0].history.map(m => m.text)).toEqual(["Deployed at last, without anyone noticing"]);
  } finally {
    vi.useRealTimers();
  }
});

it("shows what another tab wrote instead of saving over it", async () => {
  await mount();
  type(field(), "Reviewed PAY-1");
  enter();
  await settle();
  click("Edit “Reviewed PAY-1”");
  type(rewording()!, "Reviewed PAY-1 and PAY-2");
  const [entry] = await transact();
  await transact({ before: entry, after: { ...entry, history: entry.history.map(m => ({ ...m, text: "Reviewed PAY-1, approved" })) } });
  await act(async () => window.dispatchEvent(new Event("focus")));
  await settle();
  expect(host.textContent).toContain("reworded in another tab meanwhile: “Reviewed PAY-1, approved”");
  press(rewording()!, "Enter");
  await settle();
  expect(await kept()).toEqual([[["done", "Reviewed PAY-1, approved"]]]);
  click("save mine instead");
  await settle();
  expect(await kept()).toEqual([[["done", "Reviewed PAY-1 and PAY-2"]]]);
});

it("remembers yesterday's plans without copying them, and briefs from them", async () => {
  const yesterday = new Date(Date.now() - 86_400_000 * 3);
  await transact({ add: { id: crypto.randomUUID(), history: [record("next", "Investigate duplicate events", yesterday)] } });
  await transact({ add: { id: crypto.randomUUID(), history: [record("done", "Reviewed the migration", yesterday)] } });
  await mount();
  expect(host.querySelector("[aria-label='Where you left off']")?.textContent).toContain("Investigate duplicate events");
  expect(await transact()).toHaveLength(2);
  click("Stand-up");
  const lines = [...host.querySelectorAll<HTMLTextAreaElement>('textarea[aria-label="Wording for the update"]')];
  expect(lines.map(l => l.value)).toEqual(["Reviewed the migration", "Investigate duplicate events"]);
  type(lines[1], "Look into the duplicate events");
  click("In the update: Reviewed the migration");
  await act(async () => click("Copy the update"));
  const copied = host.querySelector<HTMLTextAreaElement>('[aria-label="Copy manually"]')!.value;
  // the first line was left out, the second reworded
  expect(copied).toBe("Today\n- Look into the duplicate events");
  expect((await transact()).map(e => e.history[0].text).sort()).toEqual(["Investigate duplicate events", "Reviewed the migration"]);
  click("also fix the journal");
  await settle();
  expect((await transact()).map(e => e.history.at(-1)!.text)).toContain("Look into the duplicate events");
  // picking it up writes it on today's page and leaves the original moment alone
  click("Today");
  click("on it today");
  await settle();
  const carried = (await transact()).find(e => e.history.length === 2)!;
  expect(carried.history[0].day).not.toBe(carried.history[1].day);
});

it("searches the archive by issue key", async () => {
  await mount(["archive"]);
  expect(host.textContent).toContain("Nothing in the archive yet");
  await transact({ add: { id: crypto.randomUUID(), history: [record("done", "Fixed PAY-1234 retries")] } });
  await transact({ add: { id: crypto.randomUUID(), history: [record("done", "Lunch")] } });
  await act(async () => window.dispatchEvent(new Event("focus")));
  await settle();
  const search = host.querySelector<HTMLInputElement>('input[type="search"]')!;
  type(search, "pay-1234");
  expect(host.querySelectorAll("li")).toHaveLength(1);
  type(search, "kafka");
  expect(host.textContent).toContain("Nothing on record matches");
  click("clear all");
  expect(host.querySelectorAll("li")).toHaveLength(2);
});

it("restores by adding what's missing or replacing, and erases only when asked twice", async () => {
  await mount();
  type(field(), "! Awaiting access");
  enter();
  await settle();
  const original = await transact();
  click("resolved");
  await settle();
  const upload = async (text: string) => {
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", { configurable: true, value: [{ text: async () => text }] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  };
  await upload("{");
  expect(host.textContent).toContain("isn’t a journal backup");
  const extra = { id: crypto.randomUUID(), history: [record("done", "From the backup")] };
  await upload(JSON.stringify({ version: 1, entries: [...original, extra] }));
  click("add what’s missing");
  await settle();
  const merged = await transact();
  expect(merged).toHaveLength(2);
  expect(merged.find(e => e.id === original[0].id)!.history).toHaveLength(2);
  await upload(JSON.stringify({ version: 1, entries: original }));
  // replacing deletes what is here, so it asks once more, and says how much
  click("replace everything…");
  expect(host.textContent).toContain("Delete all 2 entries here now");
  expect(await transact()).toHaveLength(2);
  click("replace the journal");
  await settle();
  expect(await transact()).toEqual(original);
  click("erase…");
  click("keep it");
  expect(await transact()).toEqual(original);
  click("erase…");
  click("erase the journal");
  await settle();
  expect(await transact()).toEqual([]);
});

it("never keeps the same words twice from a doubled key or click", async () => {
  await mount();
  type(field(), "Fixed duplicate payment processing during retries");
  act(() => {
    for (let i = 0; i < 2; i++) field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  await settle();
  expect(await transact()).toHaveLength(1);
  // a different entry right after is kept as usual
  type(field(), "Reviewed PAY-2240");
  enter();
  await settle();
  expect(await transact()).toHaveLength(2);
});

it("keeps the chosen type on reload, previews the result and opens the weekly recap", async () => {
  await mount();
  click("Blocked");
  type(field(), "Waiting on sandbox access");
  await act(async () => root.render(null));
  await mount();
  expect(host.querySelector('[aria-label="Blocked"]')?.getAttribute("aria-pressed")).toBe("true");
  click("Log entry");
  await settle();
  const preview = host.querySelector('[aria-label="Stand-up preview"]')!;
  expect(preview.querySelector("dt")?.textContent).toBe("Blockers");
  expect(preview.querySelector("dd")?.textContent).toBe("Waiting on sandbox access");
  click("This week’s recap →");
  expect(host.textContent).toContain("this week");
  expect(host.textContent).toContain("Waiting on sandbox access");
});

it("preserves spaces while typing an update and copies the same edits from Today", async () => {
  await mount();
  type(field(), "Reviewed");
  enter();
  await settle();
  click("Review & edit →");
  const wording = host.querySelector<HTMLTextAreaElement>('[aria-label="Wording for the update"]')!;
  type(wording, "Reviewed ");
  expect(wording.value).toBe("Reviewed ");
  type(wording, wording.value + "the migration");
  click("Today");
  await act(async () => click("Copy stand-up"));
  expect(host.querySelector<HTMLTextAreaElement>('[aria-label="Copy manually"]')?.value)
    .toBe("Done today\n- Reviewed the migration");
  expect(await kept()).toEqual([[["done", "Reviewed"]]]);
});

it("sets aside blockers in both the margin and the update, with an undo", async () => {
  const before = new Date(Date.now() - 86_400_000 * 2);
  await transact({ add: { id: crypto.randomUUID(), history: [record("blocked", "Database access", before)] } });
  await mount();
  click("not today");
  expect(host.textContent).not.toContain("Database access");
  click("Bring back notes set aside today");
  expect(host.querySelector('[aria-label="Stand-up preview"]')?.textContent).toContain("Database access");
});

it("uses the chosen type for pasted bullets while honoring explicit shorthand", async () => {
  await mount();
  click("Next");
  type(field(), "- Review billing\n- ! Awaiting access\n- + Fixed retries");
  enter({ ctrlKey: true });
  await settle();
  expect((await kept()).sort()).toEqual([
    [["next", "Review billing"]], [["blocked", "Awaiting access"]], [["done", "Fixed retries"]],
  ].sort());
});
