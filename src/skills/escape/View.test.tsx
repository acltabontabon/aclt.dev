// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import EscapeView from "./View";

vi.mock("@/terminal/context", () => ({
  useBlock: () => ({ block: { seed: 1 }, depth: 1, model: { id: "crisgpt" } }),
  useTerminal: () => ({ hrefFor: (path: string) => path }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLElement;
let root: Root;
const mount = () => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Monday 2 March 2026 in Manila
  vi.setSystemTime(new Date("2026-03-02T01:00:00Z"));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  localStorage.clear();
  mount();
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const open = (args: string[] = []) => act(async () => root.render(<EscapeView command="escape" args={args} />));
const save = (value: object) => localStorage.setItem("act.escape", JSON.stringify(value));
const stored = () => JSON.parse(localStorage.getItem("act.escape")!);
const grid = () => host.querySelector('[role="grid"]');
const answer = () => host.querySelector('section[aria-label="The answer"]')!.textContent!;
const plan = () => host.querySelector('section[aria-label="My plan"]')!.textContent!;
const heading = () => host.querySelector("h3")!.textContent;
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? "").includes(text) || b.textContent?.includes(text));
const click = async (text: string) => {
  const target = button(text);
  expect(target, text).toBeDefined();
  await act(async () => target!.click());
};
const cell = (date: string) => [...host.querySelectorAll<HTMLElement>('[role="gridcell"]')].find((c) => c.getAttribute("aria-label")!.startsWith(date));
const tap = async (date: string) => {
  expect(cell(date), date).toBeDefined();
  await act(async () => cell(date)!.click());
};
const set = (el: HTMLInputElement | HTMLSelectElement, value: string, event: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(event, { bubbles: true }));
  });

it("answers on a fresh visit: this month, one leave day, a calendar, one action, and nothing asked or stored", async () => {
  await open();
  expect(grid()).not.toBeNull();
  expect(host.textContent).toContain("Find me a break in March 2026");
  expect(host.textContent).toContain("up to 1 leave day");
  // the assumption it was made on is on the page, and can be changed
  expect(button("Work week: Mon–Fri. Change")).toBeDefined();
  expect(answer()).toContain("Recommended");
  expect(button("to plan")).toBeDefined();
  expect(host.textContent).toContain("Already have dates? Tap them on the calendar.");
  // no balances, no setup, until someone opens it
  expect(host.querySelector('input[aria-label="Vacation days you have left"]')).toBeNull();
  expect(localStorage.getItem("act.escape")).toBeNull();
});

it("February 2027: take Friday the 12th, save it, preview Monday in the same place, and raise the budget only when asked", async () => {
  await open(["2027-02"]);
  expect(heading()).toBe("February 2027");
  expect(answer()).toContain("12–14 February 2027");
  expect(answer()).toContain("3 days off");
  expect(answer()).toContain("Take Friday the 12th. Valentine's Day falls on Sunday.");
  expect(answer()).toContain("One vacation day, leaving 4 of 5. Back Monday.");
  // a suggestion is drawn, not saved
  expect(cell("Friday 12 February 2027")!.getAttribute("aria-label")).toContain("leave, not saved yet");
  expect(localStorage.getItem("act.escape")).toBeNull();

  await click("Add Friday to plan");
  expect(stored().fixed.pins).toEqual([["2027-02-12", "vacation", "c"]]);
  expect(cell("Friday 12 February 2027")!.getAttribute("aria-label")).toBe("Friday 12 February 2027, file vacation leave, saved in your plan");
  expect(answer()).toContain("Saved to your plan");
  expect(answer()).toContain("Out of office");
  expect(answer()).toContain("One more day gets you through Monday.");
  expect(plan()).toContain("1 leave day to file → 3 days off across 1 break.");
  expect(plan()).toContain("Vacation leave 4 of 5");

  // tapping Monday previews the change where the saved break was, and spends nothing
  await tap("Monday 15 February 2027");
  expect(answer()).toContain("Make it 4 days?");
  expect(answer()).toContain("Add Monday, 15 Feb. One more vacation day, leaving 3 of 5. Back Tuesday.");
  expect(answer()).toContain("That makes 2 leave days in February; this search was for up to 1.");
  expect(stored().fixed.pins).toHaveLength(1);
  await click("Keep 3 days");
  expect(answer()).toContain("In your plan");
  expect(stored().fixed.pins).toHaveLength(1);

  await tap("Monday 15 February 2027");
  await click("Raise budget to 2 and add Monday");
  expect(stored().fixed.pins).toEqual([["2027-02-12", "vacation", "c"], ["2027-02-15", "vacation", "c"]]);
  expect(stored().upTo).toBe(2);
  expect(host.textContent).toContain("up to 2 leave days");
  expect(plan()).toContain("2 leave days to file → 4 days off across 1 break.");
  expect(plan()).toContain("File Fri 12 Feb, Mon 15 Feb");
  expect(plan()).toContain("Back Tue 16 Feb");

  // undo takes back the last step only, dates and balance together
  await click("Undo");
  expect(stored().fixed.pins).toEqual([["2027-02-12", "vacation", "c"]]);
  expect(plan()).toContain("Vacation leave 4 of 5");
  // a saved date is removed in one tap, and isn't marked as avoided
  await tap("Friday 12 February 2027");
  await click("Remove Friday, 12 Feb from the plan");
  expect(stored().fixed).toEqual({ pins: [], guards: [] });
});

it("gives a returning visitor their plan first, and browsing another month leaves it alone", async () => {
  save({ fixed: { pins: [["2026-05-06", "vacation"], ["2026-05-07", "vacation"], ["2026-05-08", "vacation"]], guards: [] } });
  await open();
  // their trip's month, not this one, and their trip before any suggestion
  expect(heading()).toBe("May 2026");
  expect(answer()).toContain("In your plan");
  expect(answer()).toContain("6–10 May 2026");
  expect(answer()).toContain("5 days off");
  expect(answer()).not.toContain("Recommended");
  expect(plan()).toContain("3 leave days to file → 5 days off across 1 break.");
  expect(plan()).toContain("Vacation leave 2 of 5");
  expect(button("Copy dates")).toBeDefined();
  expect(button("Add to calendar")).toBeDefined();

  const before = localStorage.getItem("act.escape");
  await click("Next month");
  expect(heading()).toBe("June 2026");
  // a suggestion for June, drawn but not saved; the plan and its credits are as they were
  expect(answer()).toContain("Recommended");
  expect(localStorage.getItem("act.escape")).toBe(before);
  expect(plan()).toContain("6–10 May 2026");
  await click("Previous month");
  expect(answer()).toContain("In your plan");

  // a reload opens the same plan
  await act(async () => root.unmount());
  host.remove();
  mount();
  await open();
  expect(heading()).toBe("May 2026");
  expect(plan()).toContain("3 leave days to file → 5 days off across 1 break.");
});

it("lets an occasion lead to a break without ever making a working day free, and remembers one that isn't celebrated", async () => {
  save({ events: [["2026-04-15", "The recital"]] });
  await open(["2026-04"]);
  await tap("Wednesday 15 April 2026");
  expect(cell("Wednesday 15 April 2026")!.getAttribute("aria-label")).toContain("working day");
  expect(cell("Wednesday 15 April 2026")!.getAttribute("aria-label")).toContain("The recital");
  expect(answer()).toContain("It's The recital.");
  expect(answer()).toContain("One vacation day, leaving 4 of 5.");
  expect(button("Add Wednesday to plan")).toBeDefined();
  // looking is free: nothing was saved
  expect(stored().fixed).toBeUndefined();

  await act(async () => root.unmount());
  host.remove();
  mount();
  await open(["2027-02"]);
  await tap("Sunday 14 February 2027");
  expect(answer()).toContain("Valentine's Day.");
  await click("not celebrating");
  expect(stored().occasionsOff).toEqual(["valentines"]);
  await act(async () => cell("Sunday 14 February 2027")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  expect(answer()).not.toContain("Valentine");
});

it("shows a break whole across a month's edge, with the next month's dates on the calendar", async () => {
  save({ upTo: 2 });
  await open(["2026-12"]);
  expect(answer()).toContain("24 December 2026 – 3 January 2027");
  expect(answer()).toContain("11 days off");
  expect(answer()).toContain("Take Monday the 28th and Tuesday the 29th.");
  expect(cell("Friday 1 January 2027")).toBeDefined();
  expect(cell("Friday 1 January 2027")!.getAttribute("aria-label")).toContain("part of the suggested break");
  // leave in the next month is never added without saying so
  await act(async () => root.unmount());
  host.remove();
  mount();
  await open(["2027-03"]);
  await tap("Thursday 1 April 2027");
  expect(button("Add Thursday, outside March")).toBeDefined();
});

it("plans on the work week it is given", async () => {
  save({ workdays: [2, 3, 4, 5, 6] });
  await open(["2027-03"]);
  expect(button("Work week: Tue–Sat. Change")).toBeDefined();
  expect(answer()).toContain("Recommended");
  expect(answer()).not.toMatch(/Take (Sunday|Monday)/);
  expect(cell("Monday 1 March 2027")!.getAttribute("aria-label")).toContain("rest day");
});

it("says so when there is no leave to spend, and still shows what is free", async () => {
  save({ arsenal: { leave: { vacation: { on: true, credits: 0 } } } });
  await open(["2026-04"]);
  expect(answer()).toContain("No leave left to spend");
  expect(answer()).toContain("2–5 Apr");
  expect(button("to plan")).toBeUndefined();
  await tap("Friday 17 April 2026");
  expect(answer()).toContain("No leave left for this date. Nothing is borrowed from another kind.");
  expect(button("Add Friday")).toBeUndefined();
});

it("keeps sick leave out of suggestions until recovery days are allowed, and never borrows it silently", async () => {
  save({ arsenal: { leave: { vacation: { on: true, credits: 0 }, sick: { on: true, credits: 5 } } } });
  await open(["2026-04"]);
  expect(answer()).toContain("No leave left to spend");
  // a date picked by hand may use it, but only when the visitor chooses it themself
  await tap("Friday 17 April 2026");
  expect(answer()).toContain("Choose one yourself");
  expect(button("Add Friday")).toBeUndefined();
  const kinds = host.querySelector<HTMLSelectElement>('section[aria-label="The answer"] select')!;
  expect([...kinds.options].map((o) => o.textContent)).toContain("Sick leave · 5 left");
  await set(kinds, "sick", "change");
  await click("Add Friday to plan");
  expect(stored().fixed.pins).toEqual([["2026-04-17", "sick"]]);

  // once the employer allows planned recovery days, a suggestion may use the preset's share of it
  await act(async () => root.unmount());
  host.remove();
  mount();
  save({ preset: "strategic", arsenal: { leave: { vacation: { on: true, credits: 0 }, sick: { on: true, credits: 5, recovery: true } } } });
  await open(["2026-04"]);
  expect(answer()).toContain("One sick day, leaving 4 of 5.");
});

it("is whole without weather when the forecast can't be had", async () => {
  save({ weather: { where: "baguio", activity: "bedrot" } });
  await open(["2026-04"]);
  expect(grid()).not.toBeNull();
  expect(answer()).toContain("Recommended");
  expect(button("to plan")).toBeDefined();
  expect(host.querySelector('[role="alert"]')).toBeNull();
});

it("keeps leave and its rules behind one control, as numbers", async () => {
  await open();
  await click("Leave & preferences");
  await act(async () => [...host.querySelectorAll<HTMLElement>('[aria-label="Leave and preferences"] button')].find((b) => b.textContent!.startsWith("Leave"))!.click());
  const days = () => host.querySelector<HTMLInputElement>('input[aria-label="Vacation days you have left"]')!;
  expect(days().value).toBe("5");
  // a number that isn't whole days is put right, and said
  await act(async () => days().focus());
  await set(days(), "3.5", "input");
  await act(async () => days().blur());
  expect(days().value).toBe("3");
  expect(stored().arsenal.leave.vacation.credits).toBe(3);
  // a kind's rules show only while it is being edited
  expect(host.textContent).not.toContain("Expires on");
  await set(host.querySelector<HTMLSelectElement>('select[aria-label="Add a leave type your employer gives you"]')!, "sick", "change");
  expect(stored().arsenal.leave.sick).toMatchObject({ on: true, credits: 5 });
  expect(host.textContent).toContain("My employer allows planned recovery days on sick leave");
  expect(host.textContent).toContain("never suggested");
});

it("previews a whole stretch before saving any of it, for a direct command", async () => {
  await open(["witness", "--budget", "7"]);
  expect(host.textContent).toContain("Plan the next 12 months");
  expect(answer()).toContain("Witness Protection · a preview");
  expect(answer()).toContain("Nothing is saved until you add it");
  expect(localStorage.getItem("act.escape")).toBeNull();
  await click("to plan");
  expect(stored().fixed.pins.length).toBeGreaterThan(0);
  expect(stored().fixed.pins.length).toBeLessThanOrEqual(7);
  expect(stored().fixed.pins.every((p: string[]) => p[2] === "c")).toBe(true);
  expect(plan()).toContain("leave day");
});

it("lists the free long weekends for /longweekends, with nothing to file", async () => {
  await open(["weekends"]);
  expect(answer()).toContain("no leave needed");
  expect(button("to plan")).toBeUndefined();
});

it("lets dates saved for a break that has passed go quietly, instead of calling them conflicts", async () => {
  // 4 January 2027 in Manila: the Christmas leave saved in December is behind the visitor now
  vi.setSystemTime(new Date("2027-01-04T01:00:00Z"));
  save({ fixed: { pins: [["2026-12-28", "vacation"], ["2026-12-29", "vacation"], ["2027-02-23", "vacation"]], guards: [] } });
  await open();
  expect(heading()).toBe("February 2027");
  expect(host.textContent).not.toContain("count any more");
  expect(plan()).toContain("1 leave day to file");
});

it("says a new year's holidays aren't proclaimed yet instead of showing last year's", async () => {
  vi.setSystemTime(new Date("2028-01-05T01:00:00Z"));
  await open(["holidays"]);
  expect(host.textContent).toContain("No holidays have been proclaimed for 2028 yet");
  expect(host.textContent).toContain("No national holidays proclaimed for 2028 yet.");
  expect(host.textContent).not.toContain("in the 2027 calendar");
});
