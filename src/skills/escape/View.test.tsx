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

it("asks one question at a time and commits a balance only when the goal is chosen", async () => {
  await open();
  expect(grid()).toBeNull();
  expect(input().value).toBe("5");
  await fill("3.5");
  expect(button("Choose my escape")?.disabled).toBe(true);
  await fill("3");
  await click("Choose my escape");
  expect(grid()).toBeNull();
  expect(document.activeElement?.textContent).toContain("What kind of escape?");
  await click("change balance");
  expect(input().value).toBe("3");
  expect(localStorage.getItem("act.escape")).toBeNull();
  await click("Choose my escape");
  await click("Take one long vacation");
  expect(grid()).not.toBeNull();
  expect(host.textContent).toContain("Witness Protection");
  expect(JSON.parse(localStorage.getItem("act.escape")!).arsenal.leave.vacation.credits).toBe(3);
  expect(button("Add destination")).toBeUndefined();
  await click("Details & export");
  expect(button("Show on calendar")).toBeDefined();
  await click("Adjust plan");
  expect(button("Add destination")).toBeDefined();
  expect(button("Show on calendar")).toBeUndefined();
  await click("plan again");
  await fill("12");
  await click("Skip to calendar");
  expect(input().value).toBe("3");
  expect(host.textContent).toContain("Witness Protection");
});

it("finds free long weekends without inventing credits or asking a second question", async () => {
  await open();
  await fill("0");
  await click("Find free weekends");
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
