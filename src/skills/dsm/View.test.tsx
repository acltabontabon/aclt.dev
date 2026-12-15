// @vitest-environment jsdom
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TerminalContext } from "@/terminal/context";
import View from "./View";
import { transact } from "./store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLElement;

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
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
async function mount() {
  await act(async () => root.render(
    <TerminalContext.Provider value={{ hrefFor: () => "/privacy" } as never}><View /></TerminalContext.Provider>
  ));
  await settle();
}
function type(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const field = () => host.querySelector("textarea")!;
function enter(options?: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...options });
  act(() => { field().dispatchEvent(event); });
  return event.defaultPrevented;
}
function click(text: string) {
  const button = [...host.querySelectorAll("button")].find(el =>
    !el.closest("[hidden]") && (el.textContent?.trim() === text || el.getAttribute("aria-label") === text));
  expect(button, text).toBeDefined();
  act(() => button!.click());
}

it("captures consecutive thoughts, leaves composition and newlines alone, and renders only plain text", async () => {
  await mount();
  expect(document.activeElement).toBe(field());
  const text = '<img src="x">\n' + "a".repeat(10000);
  type(field(), text);
  expect(enter({ shiftKey: true })).toBe(false);
  expect(enter({ isComposing: true })).toBe(false);
  expect(enter()).toBe(true);
  expect(field().value).toBe("");
  type(field(), "/clear");
  enter();
  await settle();
  expect(host.querySelector("img")).toBeNull();
  expect(host.textContent).toContain(text);
  expect(host.textContent).toContain("/clear");
  expect((await transact()).length).toBe(2);
  expect(window.location.href).not.toContain("clear");
  await act(async () => root.render(null));
  await mount();
  expect(host.textContent).toContain(text);
});

it("completes, edits, excludes, searches and confirms deletion of the whole entry", async () => {
  await mount();
  click("○ Next");
  type(field(), "Test SKU-12");
  enter();
  await settle();
  click("Done");
  await settle();
  click("Entry options");
  click("Edit");
  type(host.querySelector('textarea[aria-label="Edit entry"]')!, "Tested SKU-12");
  click("Save edit");
  await settle();
  click("Standup");
  await act(async () => click("Copy standup ⧉"));
  expect(host.querySelector<HTMLTextAreaElement>('[aria-label="Copy manually"]')?.value).toBe("Today — completed:\n- Tested SKU-12");
  act(() => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
  const copy = () => [...host.querySelectorAll("button")].find(b => b.textContent === "Copy standup ⧉")!;
  expect(copy().disabled).toBe(true);
  click("Today");
  click("Standup");
  expect(copy().disabled).toBe(true);
  click("History");
  const search = host.querySelector<HTMLInputElement>('input[type="search"]')!;
  type(search, "missing");
  expect(host.textContent).toContain("No matching entries");
  type(search, "sku-12");
  expect(host.querySelectorAll("li")).toHaveLength(2);
  click("Entry options");
  click("Delete");
  expect(await transact()).toHaveLength(1);
  click("Confirm delete");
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
  expect(host.textContent).toContain("Unsaved");
  expect(host.textContent).toContain("Keep me");
  click("Retry");
  await settle();
  expect(field().value).toBe("Next draft");
  expect(await transact()).toHaveLength(1);
});

it("resolves blockers and requires confirmation to replace or erase the journal", async () => {
  await mount();
  click("! Blocked");
  type(field(), "Awaiting access");
  enter();
  await settle();
  const original = await transact();
  click("Resolve");
  await settle();
  expect((await transact())[0].history.at(-1)?.state).toBe("resolved");
  await act(async () => host.querySelector("summary")!.click());
  const upload = async (text: string) => {
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", { configurable: true, value: [{ text: async () => text }] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  };
  await upload("{");
  expect(host.textContent).toContain("Invalid, empty or unsupported backup");
  await upload(JSON.stringify({ version: 1, entries: original }));
  expect((await transact())[0].history).toHaveLength(2);
  click("Replace journal");
  await settle();
  expect(await transact()).toEqual(original);
  click("Delete journal");
  click("Cancel");
  expect(await transact()).toEqual(original);
  click("Delete journal");
  click("Delete permanently");
  await settle();
  expect(await transact()).toEqual([]);
});
