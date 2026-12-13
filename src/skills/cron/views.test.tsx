// @vitest-environment jsdom
import { act, createElement, type ComponentType } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { BlockContext, TerminalContext } from "@/terminal/context";
import type { SkillViewProps } from "../catalog";
import Cron from "./View";
import Tz from "../timezone/View";
import Pay from "../payday/View";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;

function wrap(View: ComponentType<SkillViewProps>, command: string, args: string[], depth: number) {
  const api = { run: () => {}, hrefFor: () => undefined, prefs: {}, setPrefs: () => {}, openPanel: () => {}, mood: "idle" };
  const ctx = { block: { id: "b", input: "", name: command, args, model: "m", effort: "e", seed: 7, fresh: false }, depth, model: {}, effort: { id: "x" }, first: true };
  return createElement(TerminalContext.Provider, { value: api as never }, createElement(BlockContext.Provider, { value: ctx as never }, createElement(View, { command, args })));
}

const cases: [ComponentType<SkillViewProps>, string, string[]][] = [
  [Cron, "cron", ['"0 9 * * MON-FRI"']],
  [Cron, "cron", ["next 30 2 * * * --tz America/New_York"]],
  [Cron, "cron", ["0 0 0 13 * FRI"]],
  [Cron, "cron", ["0 25 * * *"]],
  [Cron, "cron", ["@reboot"]],
  [Tz, "timezone", ["9am", "Manila", "New", "York"]],
  [Tz, "timezone", []],
  [Tz, "meeting", ["Manila", "Singapore", "London"]],
  [Tz, "timezone", ["2:30", "2026-03-08", "New", "York", "London", "Atlantis"]],
  [Cron, "cron", ['"0 30 1 * * *" --tz New York']],
  [Cron, "cron", ['"0 0 * * *" --spring']],
  [Pay, "payday", []],
  [Pay, "payday", ["configure"]],
];

it("all three views prerender and hydrate without errors or mismatches", async () => {
  for (const [View, command, args] of cases) {
    for (const depth of [0, 3]) {
      const html = renderToString(wrap(View, command, args, depth));
      expect(html.length).toBeGreaterThan(100);
      const div = document.createElement("div");
      div.innerHTML = html;
      document.body.appendChild(div);
      const errors: string[] = [];
      const orig = console.error;
      console.error = (...a: unknown[]) => errors.push(a.map(String).join(" "));
      let root!: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(div, wrap(View, command, args, depth));
      });
      console.error = orig;
      expect(errors.filter((e) => /hydrat|did not match|Warning/i.test(e)), `${command} ${args.join(" ")}`).toEqual([]);
      if (process.env.SMOKE_PRINT && depth === 3) console.log(`\n===== /${command} ${args.join(" ")}\n` + div.textContent?.replace(/\s{2,}/g, " ").slice(0, 2500));
      await act(async () => root.unmount());
      div.remove();
    }
  }
});
