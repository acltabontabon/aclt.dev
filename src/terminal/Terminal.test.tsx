// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Terminal from "./Terminal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("hover") || query.includes("pointer: fine"), addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
  HTMLElement.prototype.scrollIntoView = () => {};
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  window.scrollTo = () => {};
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const blocks = () => host.querySelectorAll("article");
const prompt = () => host.querySelector<HTMLInputElement>("#prompt")!;
const stage = () => host.querySelector<HTMLElement>("[data-stage]")!.dataset.stage;

async function type(text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(prompt(), text);
    prompt().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function submit(text: string) {
  await type(text);
  await act(async () => {
    prompt().form!.requestSubmit();
  });
}
async function choose(option: string) {
  const row = [...host.querySelectorAll<HTMLElement>('[role="option"]')].find((li) => li.textContent?.includes(option))!;
  await act(async () => row.click());
}

it("rejects an oversized paste without running a truncated command or losing the draft", async () => {
  await act(async () => root.render(<Terminal initialPath="/" />));
  await type("unfinished question");
  const paste = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(paste, "clipboardData", { value: { getData: () => "/json " + "x".repeat(9000) } });
  await act(async () => { prompt().dispatchEvent(paste); });
  expect(paste.defaultPrevented).toBe(true);
  expect(prompt().value).toBe("unfinished question");
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("Input too long");
  await type("x".repeat(9000));
  expect(prompt().value).toBe("unfinished question");
  await type("next");
  expect(host.querySelector('[role="alert"]')).toBeNull();
});

describe("preferences are configuration, not conversation", () => {
  it("has no personality or effort control on the page", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    expect(host.querySelector("button[aria-haspopup]")).toBeNull();
    expect(host.querySelector('[aria-label="Terminal settings"]')!.textContent).not.toMatch(/CrisGPT|Al dente/);
  });

  it("changes the personality from /model's picker without a block or a page", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    expect(blocks()).toHaveLength(1);
    expect(stage()).toBe("welcome");

    await submit("/model");
    expect(host.querySelector('[data-panel="model"] [role="listbox"]')).not.toBeNull();
    await choose("CrisGPT-Unhinged");

    expect(host.querySelector('[data-panel="model"]')).toBeNull();
    expect(blocks()).toHaveLength(1);
    expect(stage()).toBe("welcome");
    expect(location.pathname).toBe("/");
    expect(JSON.parse(localStorage.getItem("act.prefs")!).model).toBe("unhinged");
    // said once under the prompt, with its name (nothing else on the page shows it), and for screen readers
    expect(host.querySelector('[aria-label="Terminal settings"]')!.textContent).toContain("CrisGPT-Unhinged.");
    expect(host.querySelector('[role="status"]')!.textContent).toContain("CrisGPT-Unhinged");
  });

  it("treats a typed /effort or /model the same way", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    await submit("/effort slow");
    expect(blocks()).toHaveLength(1);
    expect(stage()).toBe("welcome");
    expect(JSON.parse(localStorage.getItem("act.prefs")!).effort).toBe("slow");
    expect(host.querySelector('[aria-label="Terminal settings"]')!.textContent).toContain("Slow-cooked.");

    // an unknown value opens the picker instead of guessing or answering
    await submit("/model nonsense");
    expect(blocks()).toHaveLength(1);
    expect(host.querySelector('[data-panel="model"]')).not.toBeNull();
    expect(host.querySelector('[role="status"]')!.textContent).toContain("No personality called");
  });

  it("cooks the next answer the new way and leaves earlier ones as they were", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    await submit("/model unhinged");
    await submit("hello");
    expect(blocks()).toHaveLength(2);
    const hello = blocks()[1];
    expect(hello.dataset.model).toBe("unhinged");

    await submit("/model architect");
    await submit("/effort instant");
    expect(blocks()).toHaveLength(2);
    // the transcript isn't rewritten: the greeting keeps the voice it was given
    expect(blocks()[1].dataset.model).toBe("unhinged");
    expect(blocks()[1].dataset.effort).toBe("aldente");
    // and offers to cook it again, only if asked
    expect(blocks()[1].textContent).toContain("re-cook");
  });
});
