// @vitest-environment jsdom
import { act, createElement, type ComponentType } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { BlockContext, TerminalContext } from "@/terminal/context";
import type { SkillViewProps } from "./catalog";
import Journal from "./dsm/View";
import Cron from "./cron/View";
import Meanwhile from "./meanwhile/View";
import Pay from "./payday/View";
import Escape from "./escape/View";
import Decide from "./decide/View";
import Focus from "./focus/View";
import Json from "./json/View";
import Coping from "./CopingView";
import Privacy from "./Privacy";
import Capitalism from "./capitalism/View";
import Underpaid from "./underpaid/View";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;

function wrap(View: ComponentType<SkillViewProps>, command: string, args: string[], depth: number) {
  const api = { run: () => {}, hrefFor: () => undefined, prefs: {}, setPrefs: () => {}, openPanel: () => {}, mood: "idle" };
  const ctx = { block: { id: "b", input: "", name: command, args, model: "m", effort: "e", seed: 7, fresh: false }, depth, model: depth === 2 ? { id: "unhinged", commentary: true } : {}, effort: { id: "x" }, first: true };
  return createElement(TerminalContext.Provider, { value: api as never }, createElement(BlockContext.Provider, { value: ctx as never }, createElement(View, { command, args })));
}

const cases: [ComponentType<SkillViewProps>, string, string[]][] = [
  [Cron, "cron", ['"0 9 * * MON-FRI"']],
  [Cron, "cron", ["next 30 2 * * * --tz America/New_York"]],
  [Cron, "cron", ["0 0 0 13 * FRI"]],
  [Cron, "cron", ["0 25 * * *"]],
  [Cron, "cron", ["@reboot"]],
  [Meanwhile, "meanwhile", ["9am Manila New York"]],
  [Meanwhile, "meanwhile", []],
  // the shortcuts: /meeting and /epoch put their mode first; /time and /timezone add nothing
  [Meanwhile, "meanwhile", ["meeting", "Manila Singapore London"]],
  [Meanwhile, "meanwhile", ["convert", "2:30 2026-03-08 New York London Atlantis"]],
  [Meanwhile, "meanwhile", ["timestamp", "1767225600"]],
  [Meanwhile, "meanwhile", ["1767225600000"]],
  [Meanwhile, "meanwhile", ["Tokyo"]],
  [Escape, "escape", []],
  [Escape, "escape", ["weekends"]],
  [Escape, "escape", ["holidays", "2027"]],
  [Escape, "escape", ["annual", "2027", "--budget", "5"]],
  [Escape, "escape", ["--budget", "0", "--workweek", "mon-sat"]],
  [Escape, "escape", ["frequent", "--month", "december"]],
  [Escape, "escape", ["2030"]],
  [Decide, "decide", []],
  [Decide, "decide", ["ramen, adobo, sinigang"]],
  [Decide, "decide", ["lunch: ramen or adobo"]],
  [Decide, "decide", ["should I buy the keyboard?"]],
  [Decide, "decide", ["teams 3 Ana, Ben, Carla, Dee, Eve"]],
  [Decide, "decide", ["dice", "2d6"]],
  [Decide, "decide", ["pick", "adobo, sinigang, ramen"]],
  [Decide, "decide", ["coin"]],
  [Focus, "focus", []],
  [Focus, "focus", ["stats"]],
  [Coping as ComponentType<SkillViewProps>, "coping", []],
  [Cron, "cron", ['"0 30 1 * * *" --tz New York']],
  [Cron, "cron", ['"0 0 * * *" --spring']],
  [Pay, "payday", []],
  [Capitalism, "capitalism", []],
  [Underpaid, "underpaid", []],
  [Underpaid, "underpaid", ["nurse", "singapore"]],
  [Underpaid, "underpaid", ["senior software engineer"]],
  [Underpaid, "underpaid", ["product manager"]],
  [Journal, "dsm", []],
  [Privacy, "privacy", []],
  [Pay, "payday", ["configure"]],
  [Json, "json", []],
  [Json, "json", ['{"id": 12345678901234567890, "tags": ["a", "b"]}']],
  [Json, "json", ["minify", "[1, 2.50, {\"a\": null}]"]],
  [Json, "json", ["{'broken': True,}"]],
  [Json, "json", ["compare"]],
];

// Keep each command independently timed and report the exact case on failure.
for (const [View, command, args] of cases) {
  it(`prerenders and hydrates /${command} ${args.join(" ")}`.trim(), async () => {
    for (const depth of [0, 2]) {
      const html = renderToString(wrap(View, command, args, depth));
      expect(html.length).toBeGreaterThan(100);
      const div = document.createElement("div");
      div.innerHTML = html;
      document.body.appendChild(div);
      const errors: string[] = [];
      const orig = console.error;
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        console.error = (...a: unknown[]) => errors.push(a.map(String).join(" "));
        await act(async () => {
          root = hydrateRoot(div, wrap(View, command, args, depth), {
            onRecoverableError: (error) => errors.push(String(error)),
          });
        });
        expect(errors, `/${command} at depth ${depth}`).toEqual([]);
        if (process.env.SMOKE_PRINT && depth === 2) console.log(`\n===== /${command} ${args.join(" ")}\n` + div.textContent?.replace(/\s{2,}/g, " ").slice(0, 2500));
      } finally {
        console.error = orig;
        await act(async () => root?.unmount());
        div.remove();
      }
    }
  });
}
