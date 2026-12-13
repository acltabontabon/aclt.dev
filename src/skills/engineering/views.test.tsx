import { createElement, type ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BlockContext, TerminalContext, type BlockCtx, type TerminalApi } from "@/terminal/context";
import type { SkillViewProps } from "../catalog";
import Uuid from "./Uuid";
import Epoch from "./Epoch";
import Diff from "./Diff";
import Regex from "./Regex";
import Base64 from "./Base64";
import Jwt from "./Jwt";
import Http from "./Http";
import Hash from "./Hash";

const api = { run: () => {}, hrefFor: () => undefined } as unknown as TerminalApi;
const block = (depth: number) => ({ block: { seed: 7 }, depth, model: { asideFrom: 3, asides: {} }, effort: { id: "x" }, first: true }) as unknown as BlockCtx;

const cases: [string, ComponentType<SkillViewProps>, string[][]][] = [
  ["uuid", Uuid, [[], ["10", "--v7"], ["banana"]]],
  ["epoch", Epoch, [[], ["1767225600"], ["86400"], ["2027-01-01T09:00"], ["next tuesday"], ["2026-02-30"]]],
  ["diff", Diff, [[]]],
  ["regex", Regex, [[], ["/(\\d+)/g a1 b22"], ["/(/"]]],
  ["base64", Base64, [[], ["encode kumusta"], ["decode /w=="], ["decode a!b"]]],
  ["jwt", Jwt, [[], ["eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIiwiZXhwIjoxfQ."], ["nope"]]],
  ["http", Http, [[], ["418"], ["5xx"], ["299"], ["999"], ["teapot"]]],
  ["hash", Hash, [[], ["noodles"]]],
];

describe("views prerender", () => {
  for (const [name, View, argSets] of cases) {
    it(name, () => {
      for (const args of argSets) {
        for (const depth of [0, 1, 2, 3]) {
          const html = renderToString(
            createElement(TerminalContext.Provider, { value: api }, createElement(BlockContext.Provider, { value: block(depth) }, createElement(View, { command: name, args }))),
          );
          expect(html.length).toBeGreaterThan(100);
        }
      }
    });
  }
});
