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

describe("going back to the beginning", () => {
  const shown = () => [...blocks()].filter((b) => !b.hidden);
  const status = () => host.querySelector('[role="status"][aria-live="polite"].visually-hidden')?.textContent ?? "";

  it("puts everything away as it was, instead of throwing it out", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    await submit("hello");
    expect(stage()).toBe("session");
    await submit("/home");
    // the welcome has the page to itself again…
    expect(stage()).toBe("welcome");
    expect(shown()).toHaveLength(1);
    expect(shown()[0].textContent).toContain("after hours");
    // …but the answer is still there, only out of sight, and Back brings it out
    expect(blocks()).toHaveLength(3);
    await act(async () => {
      const back = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
      history.back();
      await back;
    });
    expect(stage()).toBe("session");
    expect(shown()).toHaveLength(3);
  });

  it("does nothing twice", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    await submit("/home");
    await submit("back");
    expect(blocks()).toHaveLength(1);
    expect(stage()).toBe("welcome");
    expect(status()).toContain("beginning");
  });

  it("still clears when it's asked to clear", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    await submit("hello");
    await submit("/clear");
    expect(blocks()).toHaveLength(0);
  });

  it("says the same answer is ready every time it's asked for", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    await submit("hello");
    const once = status();
    await submit("hello");
    // a live region only speaks when its words change
    expect(status()).not.toBe(once);
    expect(status().trim()).toBe(once.trim());
  });
});

describe("an address nobody published", () => {
  const open = async (path: string) => {
    history.replaceState(null, "", path);
    await act(async () => root.render(<Terminal initialPath={path} />));
  };

  it("runs a command that only lacks a page", async () => {
    await open("/coffee");
    expect(host.textContent).not.toContain("command not found");
    expect(blocks()).toHaveLength(1);
    expect(host.querySelector('meta[name="robots"]') ?? document.head.querySelector('meta[name="robots"]')).not.toBeNull();
  });

  it("opens a picker for a preference, on the welcome", async () => {
    await open("/theme");
    expect(location.pathname).toBe("/");
    expect(stage()).toBe("welcome");
    expect(host.querySelector('[data-panel="theme"]')).not.toBeNull();
  });

  it("names anything else, with the nearest thing to it and what that is", async () => {
    await open("/freshit/");
    expect(host.textContent).toContain("command not found: /freshit");
    expect(host.textContent).toContain("Did you mean /freeshit?");
    expect(host.textContent).toContain("Software I made");
  });

  it("never sends someone in a hurry to a joke", async () => {
    await open("/emergency");
    expect(location.pathname).toBe("/sos");
  });
});

describe("finding things", () => {
  const options = () => [...host.querySelectorAll<HTMLElement>('[role="option"]')];

  it("keeps the whole menu to names and what they do; what to type after one shows once it's typed", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    await type("/");
    expect(options().length).toBeGreaterThan(15);
    expect(options().filter((row) => /\[.+\]/.test(row.textContent!)).map((row) => row.textContent)).toEqual([]);
    await type("/decide");
    expect(options()[0].textContent).toMatch(/\[.+\]/);
  });

  it("puts everything the menu lists in /help too", async () => {
    await act(async () => root.render(<Terminal initialPath="/" />));
    await type("/");
    const names = options().map((row) => /^\/[a-z-]+/.exec(row.textContent!.trim())![0]);
    await submit("/help");
    const listed = [...blocks()].at(-1)!.textContent!;
    expect(names.filter((name) => name !== "/help" && !listed.includes(name))).toEqual([]);
  });
});
