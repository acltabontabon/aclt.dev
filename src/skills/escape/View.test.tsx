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
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-02T01:00:00Z"));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const open = (args: string[] = []) => act(async () => root.render(<EscapeView command="escape" args={args} />));
const grid = () => host.querySelector('[role="grid"]');
const input = () => host.querySelector<HTMLInputElement>('input[aria-label="Vacation days you have left"]')!;
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
const click = async (text: string) => {
  const target = button(text);
  expect(target, text).toBeDefined();
  await act(async () => target!.click());
};
const fill = (text: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), text);
  input().dispatchEvent(new Event("input", { bubbles: true }));
});

const type = async (text: string) => {
  await act(async () => input().focus());
  await fill(text);
  await act(async () => input().blur());
};
const stored = () => JSON.parse(localStorage.getItem("act.escape")!);
const slider = (kind: string) => host.querySelector<HTMLElement>(`[role="slider"][aria-label="${kind}: how many the plan may use"]`);

it("shows the plan at once, with the leave on cards and no questions first", async () => {
  await open();
  expect(grid()).not.toBeNull();
  expect(input().value).toBe("5");
  expect(host.textContent).toContain("The Annual Vanishing");
  expect(localStorage.getItem("act.escape")).toBeNull();
  // a number that isn't whole days is put right, and said
  await type("3.5");
  expect(input().value).toBe("3");
  expect(stored().arsenal.leave.vacation.credits).toBe(3);
  // everything the plan is made with is on the page, not behind a button
  expect(button("Add destination")).toBeDefined();
  await click("Details & export");
  expect(button("Show on calendar")).toBeDefined();
});

it("adds a kind of leave in one tap, and its dots say how much the plan may use", async () => {
  await open();
  expect(slider("Sick leave")).toBeNull();
  await click("Sick leave");
  // Strategic Absence: a third of five, rounded down
  expect(slider("Sick leave")!.getAttribute("aria-valuenow")).toBe("1");
  expect(host.textContent).toContain("Strategic Absence");
  await act(async () => (slider("Sick leave")!.children[2] as HTMLElement).click());
  expect(slider("Sick leave")!.getAttribute("aria-valuenow")).toBe("3");
  expect(stored().preset).toBe("custom");
  expect(stored().arsenal.leave.sick).toMatchObject({ on: true, credits: 5, reserved: 2 });
  // the last dot the plan may use gives it back
  await act(async () => (slider("Sick leave")!.children[2] as HTMLElement).click());
  expect(slider("Sick leave")!.getAttribute("aria-valuenow")).toBe("2");
  // vacation leave kept every one of its days through all of it
  expect(slider("Vacation leave")!.getAttribute("aria-valuenow")).toBe("5");
});

it("asks a birthday for its date and nothing else, and says when it is missing", async () => {
  await open();
  await click("Birthday leave");
  expect(host.textContent).toContain("When is it?");
  const pick = (label: string, value: string) =>
    act(async () => {
      const el = host.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
  await pick("Birthday month", "6");
  await pick("Birthday day", "17");
  expect(host.textContent).not.toContain("When is it?");
  expect(stored().arsenal.birthday).toMatchObject({ month: 6, day: 17 });
  // a Wednesday: a lone day off adds nothing to the plan, so it asks instead of skipping it silently
  expect(host.textContent).toContain("Wed 17 Jun isn't in the plan");
  await click("take it anyway");
  expect(host.textContent).toContain("the plan takes Wed 17 Jun");
});

it("finds free long weekends when there is no leave to spend, without being asked", async () => {
  await open();
  await type("0");
  expect(grid()).not.toBeNull();
  expect(host.textContent).toContain("Government Sponsored");
  expect(input().value).toBe("0");
  expect(host.textContent).toContain("no leave needed");
});

it("keeps direct commands and calendars with fixed dates one step away", async () => {
  await open(["witness", "--budget", "7"]);
  expect(grid()).not.toBeNull();
  expect(input().value).toBe("7");
  expect(host.textContent).toContain("Witness Protection");
});

it("resumes a hand-edited calendar and keeps it open when reset", async () => {
  localStorage.setItem("act.escape", JSON.stringify({ fixed: { pins: [["2026-04-08", "vacation"]], guards: [] } }));
  await open();
  expect(grid()).not.toBeNull();
  expect(host.textContent).toContain("1 date fixed by you");
  await click("reset");
  expect(grid()).not.toBeNull();
});

it("lets dates fixed for a break that has passed go quietly, instead of calling them conflicts", async () => {
  // 4 January 2027 in Manila: the Christmas leave fixed in December is behind the visitor now
  vi.setSystemTime(new Date("2027-01-04T01:00:00Z"));
  localStorage.setItem("act.escape", JSON.stringify({ fixed: { pins: [["2026-12-28", "vacation"], ["2026-12-29", "vacation"], ["2027-02-23", "vacation"]], guards: [] } }));
  await open();
  expect(grid()).not.toBeNull();
  expect(host.textContent).not.toContain("outside this plan's dates");
  expect(host.textContent).not.toContain("fit the plan as it is now");
  expect(host.textContent).toContain("1 date fixed by you");
});

it("says a new year's holidays aren't proclaimed yet instead of showing last year's", async () => {
  vi.setSystemTime(new Date("2028-01-05T01:00:00Z"));
  await open(["holidays"]);
  expect(host.textContent).toContain("No holidays have been proclaimed for 2028 yet");
  expect(host.textContent).toContain("No national holidays proclaimed for 2028 yet.");
  expect(host.textContent).not.toContain("in the 2027 calendar");
});
