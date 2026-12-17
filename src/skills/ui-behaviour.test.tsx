// @vitest-environment jsdom
import { act, createElement, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Composer from "@/terminal/Composer";
import { DEFAULT_PREFS } from "@/terminal/prefs";
import { BlockContext, TerminalContext } from "@/terminal/context";
import { Editable } from "./greet/Editable";
import { Note } from "./duck/Writing";
import DeployView from "./games/Deploy";
import { write } from "./lib/storage";
import PrivacyView from "./Privacy";
import Capitalism from "./capitalism/View";
import EscapeView from "./escape/View";
import { useCopy } from "./sos/copy";
import { Choice, Modes } from "./ui";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  localStorage.clear();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

async function mount(node: ReactNode) {
  await act(async () => root.render(node));
}

function press(el: Element, init: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  act(() => {
    el.dispatchEvent(event);
  });
  return event;
}

function block(children: ReactNode, depth = 0) {
  const api = { run: () => {}, hrefFor: () => undefined, prefs: {}, setPrefs: () => {}, openPanel: () => {}, mood: "idle" };
  const ctx = { block: { id: "b", input: "", name: "x", args: [], model: "m", effort: "e", seed: 7, fresh: false }, depth, model: {}, effort: { id: "x" }, first: true };
  return createElement(TerminalContext.Provider, { value: api as never }, createElement(BlockContext.Provider, { value: ctx as never }, children));
}

describe("the workshop terminal", () => {
  it("restores focus and a draft, then gets out of the way of a new workshop", async () => {
    const render = (workshopId: string) => mount(
      <Composer workshopId={workshopId} stage="session" prefs={DEFAULT_PREFS} history={[]} noodles={0} notice={null} onConfigure={vi.fn()}
        onRun={vi.fn()} onUnlock={vi.fn()} onPreviewTheme={vi.fn()} />,
    );
    const launcher = () => host.querySelector<HTMLButtonElement>('button[aria-controls="terminal-prompt"]')!;
    await render("workshop-1");
    expect(launcher().textContent).toContain("open terminal");
    act(() => launcher().click());
    const field = host.querySelector<HTMLInputElement>("#prompt")!;
    expect(document.activeElement).toBe(field);
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "draft");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    press(field, { key: "Escape" });
    expect(document.activeElement).toBe(launcher());
    expect(launcher().textContent).toContain("resume terminal");
    act(() => launcher().click());
    expect(field.value).toBe("draft");
    expect(document.activeElement).toBe(field);
    await render("workshop-2");
    expect(launcher().getAttribute("aria-expanded")).toBe("false");
    expect(field.closest("[hidden]")).not.toBeNull();
  });
});

describe("keys that belong to the browser", () => {
  it("Choice and Modes leave Alt/Cmd/Ctrl+Arrow alone (history and tab switching) and still move on a bare arrow", async () => {
    const picked: string[] = [];
    await mount(
      createElement(Choice<"a" | "b">, {
        label: "x",
        value: "a",
        options: [
          { value: "a", label: "a" },
          { value: "b", label: "b" },
        ],
        onChange: (v) => picked.push(v),
      }),
    );
    const first = host.querySelector("[role=radio]")!;
    for (const mod of [{ altKey: true }, { metaKey: true }, { ctrlKey: true }]) {
      expect(press(first, { key: "ArrowRight", ...mod }).defaultPrevented).toBe(false);
    }
    expect(picked).toEqual([]);
    expect(press(first, { key: "ArrowRight" }).defaultPrevented).toBe(true);
    expect(picked).toEqual(["b"]);

    await mount(
      createElement(Modes<"a" | "b">, {
        label: "m",
        value: "a",
        options: [
          { value: "a", label: "a" },
          { value: "b", label: "b" },
        ],
        onChange: (v) => picked.push(v),
        children: "panel",
      }),
    );
    const tab = host.querySelector("[role=tab]")!;
    expect(press(tab, { key: "ArrowLeft", altKey: true }).defaultPrevented).toBe(false);
    expect(press(tab, { key: "ArrowLeft" }).defaultPrevented).toBe(true);
  });
});

describe("Deploy", () => {
  it("a held key plays one decision, not the whole game", async () => {
    await mount(block(createElement(DeployView)));
    const area = host.querySelector<HTMLElement>("[data-keys]")!;
    const clockBefore = host.querySelector("section p")?.textContent;
    press(area, { key: "1" });
    const clockAfter = host.querySelector("section p")?.textContent;
    expect(clockAfter).not.toBe(clockBefore);
    const log = () => host.textContent;
    const snapshot = log();
    press(area, { key: "1", repeat: true });
    press(area, { key: "1", repeat: true });
    expect(log()).toBe(snapshot);
  });
});

describe("Privacy", () => {
  const click = async (label: string) => {
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === label)!;
    await act(async () => button.click());
  };

  it("confirms bulk deletion, rescans and preserves other storage", async () => {
    localStorage.setItem("act.json", '{"indent":"4"}');
    localStorage.setItem("other", "keep");
    await mount(block(createElement(PrivacyView)));
    await click("forget all local storage");
    await click("cancel");
    expect(localStorage.getItem("act.json")).not.toBeNull();
    await click("forget all local storage");
    localStorage.setItem("act.tz", "{}");
    await click("yes, delete saved data");
    expect(localStorage.getItem("act.json")).toBeNull();
    expect(localStorage.getItem("act.tz")).toBeNull();
    expect(localStorage.getItem("other")).toBe("keep");
    expect(host.textContent).toContain("Saved data deleted");
  });

  it("refreshes for this tab and other tabs, never showing a stored value", async () => {
    await mount(block(createElement(PrivacyView)));
    await act(async () => { write("act.focus.intent", "private thought"); });
    expect(host.textContent).toContain("1 entry");
    expect(host.innerHTML).not.toContain("private thought");
    localStorage.setItem("act.capitalism", '{"amount":"91234567"}');
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "act.capitalism" })); });
    expect(host.textContent).toContain("2 entries");
    expect(host.innerHTML).not.toContain("91234567");
    await click("forget");
    expect(localStorage.getItem("act.capitalism")).toBeNull();
    expect(localStorage.getItem("act.focus.intent")).not.toBeNull();
    expect(host.textContent).toContain("1 entry");
  });

  it("does not claim a failed deletion succeeded", async () => {
    localStorage.setItem("act.old", "private");
    await mount(block(createElement(PrivacyView)));
    const remove = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("blocked"); });
    try {
      await click("forget");
      expect(host.textContent).toContain("Couldn’t finish deleting");
      expect(host.textContent).toContain("1 entry");
    } finally {
      remove.mockRestore();
    }
  });

  it("distinguishes blocked storage from an empty browser", async () => {
    const read = vi.spyOn(Storage.prototype, "length", "get").mockImplementation(() => { throw new Error("blocked"); });
    try {
      await mount(block(createElement(PrivacyView)));
      expect(host.textContent).toContain("Browser storage is unavailable");
      expect(host.textContent).not.toContain("No saved entries");
    } finally {
      read.mockRestore();
    }
  });
});

describe("useCopy", () => {
  it("an earlier copy's timer does not cut a later copy's answer short", async () => {
    vi.useFakeTimers();
    Object.assign(navigator, { clipboard: { writeText: async () => {} } });
    let state = "";
    let run!: ReturnType<typeof useCopy>[1];
    function Probe() {
      const [s, r] = useCopy();
      state = s;
      run = r;
      return null;
    }
    await mount(createElement(Probe));
    await act(async () => void (await run("a")));
    expect(state).toBe("copied");
    await act(async () => void (await vi.advanceTimersByTimeAsync(1900)));
    await act(async () => void (await run("b")));
    // the first copy's two seconds are up here; the second one's are not
    await act(async () => void (await vi.advanceTimersByTimeAsync(300)));
    expect(state).toBe("copied");
    await act(async () => void (await vi.advanceTimersByTimeAsync(1800)));
    expect(state).toBe("idle");
  });
});

describe("editing in place", () => {
  it("Editable: Enter and Escape put focus back on the text, and Enter during composition does not finish", async () => {
    function Host() {
      const [v, setV] = useState("Happy birthday");
      return createElement(Editable, { value: v, onChange: setV, label: "Headline", max: 80 });
    }
    await mount(createElement(Host));
    const rest = () => host.querySelector<HTMLElement>("[role=button]")!;
    await act(async () => rest().click());
    const field = host.querySelector("textarea")!;
    expect(document.activeElement).toBe(field);
    const composing = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true });
    act(() => void field.dispatchEvent(composing));
    expect(host.querySelector("textarea")).not.toBeNull();
    press(field, { key: "Enter" });
    expect(host.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(rest());
    await act(async () => rest().click());
    press(host.querySelector("textarea")!, { key: "Escape" });
    expect(document.activeElement).toBe(rest());
  });

  it("a duck note: Cmd+Enter and Escape put focus back on the note", async () => {
    const entry = { id: 1, kind: "problem", text: "it fails on Fridays" } as never;
    await mount(createElement(Note, { entry, lit: false, onHover: () => {}, onEdit: () => {}, onKind: () => {} }));
    const written = () => host.querySelector<HTMLElement>("[role=button][title=Edit]")!;
    await act(async () => written().click());
    press(host.querySelector("textarea")!, { key: "Enter", metaKey: true });
    expect(host.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(written());
    await act(async () => written().click());
    press(host.querySelector("textarea")!, { key: "Escape" });
    expect(document.activeElement).toBe(written());
  });
});

describe("salary results", () => {
  it.each([0, 3])("keeps long dates and figures separate from their explanations at depth %i", async (depth) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T02:00:00Z"));
    await mount(block(<Capitalism command="capitalism" args={[]} />, depth));
    const field = host.querySelector<HTMLInputElement>('input[aria-label="Monthly basic salary, gross"]')!;
    const enter = (value: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    enter("98500");
    const section = host.querySelector('section[aria-label="Unsolicited financial realities"]')!;
    const next = section.querySelectorAll("header button")[1] as HTMLButtonElement;
    const first = section.textContent;
    expect(section.querySelectorAll("article")).toHaveLength(depth ? 2 : 1);
    const figures: string[] = [];
    do {
      for (const article of section.querySelectorAll("article")) {
        const figure = article.querySelector<HTMLElement>("p > span")!;
        figures.push(figure.textContent);
        expect(figure.style.getPropertyValue("--chars")).toBe(String(figure.textContent.length));
        expect(figure.parentElement?.nextElementSibling?.textContent).toBeTruthy();
      }
      act(() => next.click());
    } while (section.textContent !== first && figures.length < 100);
    expect(section.textContent).toBe(first);
    expect(figures).toContain("February 24");
    expect(localStorage.getItem("act.capitalism")).toBeNull();

    enter("1000m");
    expect(host.querySelector('[aria-label="Your salary"]')?.hasAttribute("data-long")).toBe(true);
    expect(host.querySelector("dl[data-month]")?.textContent).toContain("₱1,000,000,000.00");
    for (const tab of host.querySelectorAll<HTMLButtonElement>('[role="tab"]')) {
      act(() => tab.click());
      expect(host.querySelector('[role="tabpanel"]')?.getAttribute("aria-labelledby")).toBe(tab.id);
    }
    expect(host.querySelector('[role="tabpanel"]')?.textContent).toContain("Secs. 5 and 9");
  });
});

describe("escape planner", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T04:00:00Z"));
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    HTMLElement.prototype.scrollIntoView = vi.fn();
    await mount(block(<EscapeView command="escape" args={[]} />));
    const skip = [...host.querySelectorAll("button")].find((b) => b.textContent === "Skip to calendar")!;
    act(() => skip.click());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  });

  const button = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`)!;
  const grid = () => host.querySelector<HTMLElement>('[role="grid"]')!;
  const current = () => host.querySelector('[aria-label="Every break in the plan"] [aria-current]')!;
  const activeDay = () => document.getElementById(grid().getAttribute("aria-activedescendant")!)!;

  it("browses breaks in place and reveals the chosen date on demand", () => {
    const first = current();
    act(() => button("Next break").click());
    expect(current()).not.toBe(first);
    expect(host.querySelector('[aria-label="Selected dates"]')).toBeNull();
    act(() => button("Previous break").click());
    expect(current()).toBe(first);
    const show = [...host.querySelectorAll("button")].find((b) => b.textContent.includes("Show dates"))!;
    act(() => show.click());
    expect(document.activeElement).toBe(grid());
    expect(activeDay().getAttribute("aria-selected")).toBe("true");
    expect(activeDay().getAttribute("data-mark")).toBe("leave");
    expect(host.querySelector('[aria-label="Selected dates"]')).not.toBeNull();
    press(grid(), { key: "Escape" });
    expect(host.querySelector('[aria-label="Selected dates"]')).toBeNull();
  });

  it("jumps across years without applying leave and keeps the grid keyboard accessible", () => {
    const jump = host.querySelector<HTMLSelectElement>('[aria-label="Jump to month"]')!;
    const saved = localStorage.getItem("act.escape");
    act(() => {
      jump.value = [...jump.options].find((o) => o.text === "Dec 2027")!.value;
      jump.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(activeDay().getAttribute("aria-label")).toContain("1 December 2027");
    expect(host.querySelector('[aria-label="Selected dates"]')).toBeNull();
    press(grid(), { key: "ArrowRight" });
    expect(activeDay().getAttribute("aria-label")).toContain("2 December 2027");
    expect(localStorage.getItem("act.escape")).toBe(saved);
  });

  it("handles a pasted fractional balance as whole credits and explains the remainder", () => {
    const field = host.querySelector<HTMLInputElement>('[aria-label="Vacation days you have left"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "1.5");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    press(field, { key: "Enter" });
    expect(field.value).toBe("1");
    expect(host.querySelector('[role="status"]')?.textContent).toContain("1 whole day");
  });

  it("offers undo and redo as soon as a date is edited", () => {
    const day = host.querySelector<HTMLElement>('[role="gridcell"][data-mark="work"]:not([data-out])')!;
    expect(button("Undo")).toBeNull();
    act(() => day.click());
    const vacation = host.querySelector<HTMLButtonElement>('[aria-label="Selected dates"] button[data-kind="vacation"]')!;
    act(() => vacation.click());
    expect(day.hasAttribute("data-pin")).toBe(true);
    act(() => button("Undo").click());
    expect(day.hasAttribute("data-pin")).toBe(false);
    act(() => button("Redo").click());
    expect(day.hasAttribute("data-pin")).toBe(true);
  });

  it("keeps the balance separate from the cost of a no-leave plan and restores focus on Escape", () => {
    const adjust = [...host.querySelectorAll("button")].find((b) => b.textContent.includes("Adjust plan"))!;
    act(() => adjust.click());
    const goal = button("Compare plans");
    act(() => goal.click());
    const free = [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent.includes("no leave at all"))!;
    act(() => free.click());
    expect(host.querySelector<HTMLInputElement>('[aria-label="Vacation days you have left"]')!.value).toBe("5");
    expect(host.textContent).toContain("0 leave days used");
    press(free, { key: "Escape" });
    expect(document.activeElement).toBe(goal);
    expect(goal.getAttribute("aria-expanded")).toBe("false");
  });
});
