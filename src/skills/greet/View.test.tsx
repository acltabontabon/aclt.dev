// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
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
