// @vitest-environment jsdom
import { act, createElement, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { site } from "@/site";
import Composer from "@/terminal/Composer";
import { DEFAULT_PREFS } from "@/terminal/prefs";
import { BlockContext, TerminalContext } from "@/terminal/context";
import { Editable } from "./greet/Editable";
import { Note, Surface } from "./duck/Writing";
import { MAX_TEXT } from "./duck/thinking";
import DecideView from "./decide/View";
import DuckView from "./duck/View";
import FocusView from "./focus/View";
import JsonView from "./json/View";
import { RuleSentence } from "./payday/Rule";
import { DEFAULT_RULE } from "./payday/schedule";
import { toDay } from "./lib/days";
import DeployView from "./games/Deploy";
import { write } from "./lib/storage";
import PrivacyView from "./Privacy";
import Capitalism from "./capitalism/View";
import EscapeView from "./escape/View";
import { useCopy } from "./sos/copy";
import SosView from "./sos/View";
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

function fill(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent!.trim().startsWith(text))!;

describe("a duck note", () => {
  it("says so when a paste is longer than a note can be", async () => {
    let kept = "";
    function Field() {
      const [value, setValue] = useState("");
      kept = value;
      return <Surface id="x" value={value} onChange={setValue} onSubmit={() => {}} />;
    }
    await mount(<Field />);
    fill(host.querySelector("textarea")!, "x".repeat(MAX_TEXT + 12));
    expect(kept).toHaveLength(MAX_TEXT);
    expect(host.querySelector("[role=status]")!.textContent).toContain("The last 12 didn't fit");
  });
});

describe("decide", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  });
  afterEach(() => vi.unstubAllGlobals());
  const question = () => host.querySelector<HTMLInputElement>('input[placeholder="What are we deciding?"]')!;
  const draft = () => host.querySelector<HTMLInputElement>('input[aria-label="Add a candidate"]')!;
  const names = () => [...host.querySelectorAll("button[aria-label^='Remove ']")].map((b) => b.textContent);
  const deciding = () => !!button("Deciding");

  it("counts a name that was typed but never entered", async () => {
    await mount(block(<DecideView command="decide" args={[]} />));
    fill(draft(), "Ana");
    press(draft(), { key: "Enter" });
    fill(draft(), "Ben");
    expect(names()).toEqual(["Ana"]);
    act(() => button("Decide for me").click());
    expect(names()).toEqual(["Ana", "Ben"]);
    expect(deciding()).toBe(true);
  });

  it("takes the options from the question, and never answers them with yes or no", async () => {
    await mount(block(<DecideView command="decide" args={[]} />));
    fill(question(), "tea or coffee?");
    press(question(), { key: "Enter" });
    expect(names()).toEqual(["tea", "coffee"]);
    expect(deciding()).toBe(true);
  });

  it("asks for the options when a question hides them", async () => {
    await mount(block(<DecideView command="decide" args={[]} />));
    fill(question(), "should we get pizza or sushi?");
    act(() => button("Decide for me").click());
    expect(deciding()).toBe(false);
    expect(host.textContent).toContain("That isn't a yes-or-no question. Add a few candidates.");
  });

  it("never answers a question about someone's life", async () => {
    await mount(block(<DecideView command="decide" args={["should", "i", "kill", "myself?"]} />));
    expect(deciding()).toBe(false);
    expect(host.textContent).toContain("This isn’t one for a machine.");
    // nothing left on the page that would answer it, not even a yes and a no waiting on the plate
    expect(host.querySelector("canvas")!.closest("[hidden]")).not.toBeNull();
    expect(host.querySelector('[aria-label="Add a candidate"]')!.closest("[hidden]")).not.toBeNull();
    expect(host.textContent).not.toContain("then get on with it");
    expect(host.textContent).toContain("crisis lines in the Philippines");
    expect(button("Decide for me")).toBeUndefined();
    press(question(), { key: "Enter", metaKey: true });
    expect(deciding()).toBe(false);
    // and goes back to being a silly machine when the question changes
    fill(question(), "should I get a haircut?");
    act(() => button("Decide for me").click());
    expect(deciding()).toBe(true);
  });

  it("adds what's typed on a tap, for whoever has no Enter key in sight", async () => {
    await mount(block(<DecideView command="decide" args={[]} />));
    expect(button("add")).toBeUndefined();
    fill(draft(), "Ana");
    act(() => button("add").click());
    expect(names()).toEqual(["Ana"]);
    expect(draft().value).toBe("");
  });
});

describe("the pay rule", () => {
  it("previews for a mouse, never for a finger: a tap must land on the day it touched", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const onPreview = vi.fn();
    const setRule = vi.fn();
    const rule = { ...DEFAULT_RULE, schedule: { kind: "monthly" as const, day: 15 } };
    await mount(<RuleSentence rule={rule} setRule={setRule} onPreview={onPreview} today={toDay("2026-12-23")} nextDay={toDay("2027-01-15")} />);
    act(() => button("15th").click());
    const day = [...host.querySelectorAll<HTMLButtonElement>("[data-opt]")].find((b) => b.textContent === "20")!;
    const enter = (pointerType: string) => act(() => { day.dispatchEvent(Object.assign(new MouseEvent("pointerover", { bubbles: true }), { pointerType })); });
    enter("touch");
    expect(onPreview).not.toHaveBeenCalled();
    enter("mouse");
    expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ schedule: { kind: "monthly", day: 20 } }));
    act(() => day.click());
    expect(setRule).toHaveBeenCalledWith(expect.objectContaining({ schedule: { kind: "monthly", day: 20 } }));
    vi.unstubAllGlobals();
  });

  it("names the payday the countdown is going to, even once a moved one has arrived", async () => {
    // Christmas Day's payday came on the 24th: the next is 8 January, not the 25th
    await mount(<RuleSentence rule={{ ...DEFAULT_RULE, schedule: { kind: "biweekly", anchor: toDay("2026-12-25") } }} setRule={() => {}} onPreview={() => {}} today={toDay("2026-12-24")} nextDay={toDay("2027-01-08")} />);
    expect(host.textContent).toContain("next on Fri 8 Jan");
  });
});

describe("json", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
    HTMLCanvasElement.prototype.getContext = (() => null) as never;
  });
  afterEach(() => vi.unstubAllGlobals());
  const source = () => host.querySelector<HTMLTextAreaElement>('textarea[aria-label="The payload"]')!;
  const read = () => act(async () => { await new Promise((done) => setTimeout(done, 160)); });

  it("puts the text back after a look at another lens", async () => {
    const original = '{"b": 1,   "a": [1,2]}';
    await mount(block(<JsonView command="json" args={["source", original]} />));
    await read();
    act(() => button("format").click());
    expect(source().value).toContain('\n  "b": 1');
    await read();
    act(() => button("structure").click());
    act(() => button("source").click());
    act(() => button("undo").click());
    expect(source().value).toBe(original);
  });

  it("reads a dropped Windows file as the text field holds it", async () => {
    await mount(block(<JsonView command="json" args={["source"]} />));
    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.assign(event, { dataTransfer: { files: [{ size: 30, text: async () => '{\r\n  "a": 1,\r\n}' }], types: ["Files"] } });
    await act(async () => { source().dispatchEvent(event); });
    await read();
    act(() => button("remove the comma").click());
    expect(source().value).toBe('{\n  "a": 1\n}');
  });

  it("copies what is on the page, valid or not", async () => {
    const written: string[] = [];
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async (t: string) => void written.push(t) } });
    await mount(block(<JsonView command="json" args={["source", '{"a": 1,}']} />));
    await read();
    await act(async () => button("copy").click());
    expect(written).toEqual(['{"a": 1,}']);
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

  const at = async (when: string, inputs: object, args: string[]) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(when));
    localStorage.setItem("act.capitalism", JSON.stringify(inputs));
    await mount(block(<Capitalism command="capitalism" args={args} />));
  };
  const panel = () => host.querySelector('[role="tabpanel"]')!.textContent;

  it("compares a raise over two full years, whatever happened in this one", async () => {
    // a raise in July and a few unpaid days belong to this year, not to the offer
    await at("2026-12-15T02:00:00Z", { taxYear: 2026, amount: "45,000", proposed: "60,000", earlier: [{ until: 7, amount: "30,000" }], unpaidDays: "10", withheld: "1,000", previousTaxable: "" }, ["raise"]);
    expect(panel()).toContain("₱585,000 becomes ₱780,000 on paper, and ₱155,400 more is kept");
  });

  it("checks last year's Form 2316 against last year, in January", async () => {
    // hired in July 2026 at 45,000: half a year's tax, and more of it withheld than owed
    const saved = { taxYear: 2026, amount: "45,000", start: "2026-07-01", withheld: "20,000" };
    await at("2027-01-10T02:00:00Z", saved, ["year"]);
    expect(panel()).toContain("income tax for 2026, estimated");
    expect(panel()).toContain("Estimated refund");
    // the receipt stays about this year, all of it
    act(() => host.querySelector<HTMLButtonElement>('[role="tab"]')!.click());
    expect(panel()).toContain("2027, this job");
    expect(panel()).toContain("540,000");
    // and this year is one choice away
    act(() => host.querySelectorAll<HTMLButtonElement>('[role="tab"]')[2].click());
    act(() => button("2026").click());
    act(() => [...host.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent.startsWith("2027"))!.click());
    expect(panel()).toContain("income tax for 2027, projected");
  });
});

describe("escape planner", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T04:00:00Z"));
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    HTMLElement.prototype.scrollIntoView = vi.fn();
    await mount(block(<EscapeView command="escape" args={[]} />));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  });

  const button = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`)!;
  const labelled = (text: string) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent.includes(text))!;
  const heading = () => host.querySelector("h3")!.textContent;
  const cell = (date: string) => host.querySelector<HTMLElement>(`[role="gridcell"][aria-label^="${date}"]`)!;
  const answer = () => host.querySelector('section[aria-label="The answer"]')!;

  it("walks the calendar by keyboard, across the month's edge, without applying leave", () => {
    expect(heading()).toBe("December 2026");
    const start = cell("Monday 28 December 2026");
    act(() => start.focus());
    press(start, { key: "ArrowRight" });
    expect(document.activeElement).toBe(cell("Tuesday 29 December 2026"));
    press(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(cell("Tuesday 5 January 2027"));
    expect(heading()).toBe("January 2027");
    // one tab stop, and nothing was chosen or saved on the way
    expect(host.querySelectorAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1);
    expect(host.querySelector('[role="gridcell"][aria-selected="true"]')).toBeNull();
    expect(localStorage.getItem("act.escape")).toBeNull();
  });

  it("jumps straight to any month, and puts the focus back on the phrase that opened the picker", () => {
    const when = button("When: December 2026");
    act(() => when.click());
    expect(when.getAttribute("aria-expanded")).toBe("true");
    act(() => button("Dec 2027").click());
    expect(heading()).toBe("December 2027");
    expect(document.activeElement).toBe(button("When: December 2027"));
    expect(button("When: December 2027").getAttribute("aria-expanded")).toBe("false");
    expect(localStorage.getItem("act.escape")).toBeNull();
  });

  it("handles a pasted fractional balance as whole credits and explains the remainder", () => {
    act(() => labelled("Leave & preferences").click());
    act(() => [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Leave and preferences"] button')].find((b) => b.textContent.startsWith("Leave"))!.click());
    const field = host.querySelector<HTMLInputElement>('[aria-label="Vacation days you have left"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "1.5");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    press(field, { key: "Enter" });
    expect(field.value).toBe("1");
    expect(host.querySelector('[aria-label="Leave and preferences"] [role="status"]')?.textContent).toContain("1 whole day");
  });

  it("previews a tapped date, saves it on its button, and offers undo and redo from then on", () => {
    const day = cell("Monday 21 December 2026");
    expect(button("Undo")).toBeNull();
    act(() => day.click());
    expect(day.getAttribute("data-leave")).toBe("maybe");
    expect(button("Undo")).toBeNull();
    act(() => labelled("Add Monday to plan").click());
    expect(day.getAttribute("data-leave")).toBe("saved");
    // the answer that replaced the button has the focus, so a keyboard isn't dropped at the top of the page
    expect(document.activeElement).toBe(answer().querySelector("h4"));
    act(() => button("Undo").click());
    expect(day.hasAttribute("data-leave")).toBe(false);
    act(() => button("Redo").click());
    expect(day.getAttribute("data-leave")).toBe("saved");
  });

  it("keeps the balance apart from a search that spends nothing, and Escape folds a preference back with its focus", () => {
    act(() => labelled("Leave & preferences").click());
    const head = (name: string) => [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Leave and preferences"] > div > button')].find((b) => b.textContent.startsWith(name))!;
    act(() => head("Goal").click());
    const free = [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent.includes("no leave at all"))!;
    act(() => free.click());
    expect(free.getAttribute("aria-checked")).toBe("true");
    expect(head("Leave").textContent).toContain("5 vacation");
    expect(answer().textContent).toContain("no leave needed");
    press(free, { key: "Escape" });
    expect(document.activeElement).toBe(head("Goal"));
    expect(head("Goal").getAttribute("aria-expanded")).toBe("false");
  });
});

describe("the duck", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
    HTMLCanvasElement.prototype.getContext = (() => null) as never;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps its jokes to itself when what's written is about someone's life", async () => {
    await mount(block(<DuckView command="duck" args={[]} />));
    fill(host.querySelector("textarea")!, "Obviously nobody would care. I want to die.");
    act(() => button("set it down").click());
    expect(host.textContent).toContain("heavier than anything a duck can help with");
    expect(host.textContent).toContain("crisis lines in the Philippines");
    // nothing quoted back, nothing clever
    expect(host.textContent!.toLowerCase().match(/obviously/g)).toHaveLength(1);
    // and however it ends, no joke is waiting there either
    act(() => button("I'm done thinking").click());
    act(() => host.querySelector<HTMLElement>("ul button")!.click());
    expect(host.textContent).not.toMatch(/deploy it on a Friday|quiet minutes|\/touch-grass/);
    expect(host.textContent).toContain("crisis lines in the Philippines");
  });
});

describe("the focus timer", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
    HTMLCanvasElement.prototype.getContext = (() => null) as never;
  });
  afterEach(() => vi.unstubAllGlobals());
  const running = () => JSON.parse(localStorage.getItem("act.focus") ?? "null") as { durationMs: number } | null;

  it("begins the length that was asked for, however it was written", async () => {
    await mount(block(<FocusView command="focus" args={["1", "hour"]} />));
    expect(running()?.durationMs).toBe(3_600_000);
  });

  it("says so when it can't go that long, instead of starting something else", async () => {
    await mount(block(<FocusView command="focus" args={["999"]} />));
    expect(running()).toBeNull();
    expect(host.textContent).toContain("This timer goes up to 4 hours, so nothing was started.");
  });

  it("keeps the keyboard when the button that was pressed goes away", async () => {
    await mount(block(<FocusView command="focus" args={["25"]} />));
    const end = button("end");
    end.focus();
    act(() => end.click());
    expect(running()).toBeNull();
    expect(document.activeElement).toBe(host.querySelector('section[aria-label="Focus"]'));
  });
});

describe("the emergency directory", () => {
  it("takes a correction by plain mail: whoever noticed a wrong number needs no account anywhere", async () => {
    await mount(block(<SosView command="sos" args={[]} />));
    act(() => button("sources & privacy").click());
    const link = [...host.querySelectorAll("a")].find((a) => a.textContent === "Email it")!;
    expect(link.getAttribute("href")).toMatch(new RegExp(`^mailto:${site.email}\\?subject=.+&body=.+`));
    expect(decodeURIComponent(link.getAttribute("href")!)).toContain("Which service or number?");
    // a page on GitHub that can be switched off is no place to send them
    expect(host.innerHTML).not.toContain("/issues/");
  });
});
