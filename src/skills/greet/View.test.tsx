// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decode } from "./payload";
import GreetView from "./View";

vi.mock("@/terminal/context", () => ({ useBlock: () => ({ block: { id: "initial", seed: 41 } }) }));
vi.mock("./art/runtime", () => ({
  ArtRuntime: class {
    configure() {}
    layout() {}
    destroy() {}
    replay() {}
    rest() {}
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("mixes a heartfelt letter with a different design and seals exactly that preview", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("CompressionStream", undefined);
  const writeText = vi.fn<(url: string) => Promise<void>>().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const choose = async (label: string, text: string) => {
    await act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label^="${label}:"]`)!.click());
    const option = [...host.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes(text));
    await act(async () => option!.click());
  };
  const body = () => host.querySelector('[aria-label^="The words:"]')!.textContent;
  try {
    await act(async () => root.render(<GreetView command="greet" args={["birthday", "--to", "Maya"]} />));
    await choose("Length", "full letter");
    await choose("Personality", "heartfelt");
    const words = body();
    expect(words).toContain("Maya");
    expect(words!.length).toBeGreaterThan(250);
    await choose("Design", "Moon tide");
    expect(body()).toBe(words);
    expect(host.querySelector("[data-scene]")?.getAttribute("data-scene")).toBe("tide");
    const seal = [...host.querySelectorAll("button")].find((button) => button.textContent?.includes("Seal it"));
    await act(async () => seal!.click());
    // sealing fetches the sentence table first
    await act(async () => vi.waitFor(() => expect(writeText).toHaveBeenCalled()));
    const url = new URL(writeText.mock.calls[0][0]);
    expect(await decode(url.hash)).toMatchObject({ ok: true, greeting: { to: "Maya", b: words, p: "sincere", a: "tide" } });
    expect(localStorage.getItem("act.greet")).not.toContain("Maya");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    Reflect.deleteProperty(navigator, "clipboard");
    vi.unstubAllGlobals();
  }
});

describe("the sender's own words", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(async () => {
    localStorage.clear();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.stubGlobal("CompressionStream", undefined);
    await act(async () => root.render(<GreetView command="greet" args={["birthday", "--to", "Anna"]} />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    Reflect.deleteProperty(navigator, "clipboard");
    vi.unstubAllGlobals();
  });
  const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
  const words = () => host.querySelector('[aria-label^="The words:"]')!;
  const choose = async (label: string, text: string) => {
    await act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label^="${label}:"]`)!.click());
    const option = [...host.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes(text));
    await act(async () => option!.click());
  };
  const fill = async (field: HTMLTextAreaElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const write = async (text: string) => {
    await act(async () => (words() as HTMLElement).click());
    const field = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="The words"]')!;
    await fill(field, text);
    await act(async () => field.blur());
  };

  it("follows a corrected name", async () => {
    await write("Dear Anna, see you on Saturday.");
    await fill(host.querySelector<HTMLTextAreaElement>("[data-art-name]")!, "Ana");
    expect(words().textContent).toBe("Dear Ana, see you on Saturday.");
  });

  it("survives choosing what was already chosen, and comes back after choosing something else", async () => {
    await write("Written by hand, for Anna.");
    await choose("Personality", "witty");
    expect(words().textContent).toBe("Written by hand, for Anna.");
    await choose("Personality", "heartfelt");
    expect(words().textContent).not.toContain("Written by hand");
    await act(async () => button("put my own words back")!.click());
    expect(words().textContent).toBe("Written by hand, for Anna.");
    expect(button("put my own words back")).toBeUndefined();
  });

  it("keeps the keyboard when the seal takes its button away", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
    const seal = button("Seal it")!;
    seal.focus();
    await act(async () => seal.click());
    await act(async () => vi.waitFor(() => expect(host.textContent).toContain("Sealed. This is what")));
    expect(document.activeElement?.textContent).toContain("Sealed.");
    await act(async () => button("keep editing")!.click());
    expect(document.activeElement).toBe(button("Seal it"));
  });
});
