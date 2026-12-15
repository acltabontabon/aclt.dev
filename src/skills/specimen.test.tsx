import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LISTED } from "./catalog";
import { Specimen } from "./Specimen";

describe("each coping mechanism's specimen", () => {
  it("draws every listed tool but /sos, which stays plain", () => {
    for (const skill of LISTED) {
      const markup = renderToStaticMarkup(createElement(Specimen, { command: skill.command }));
      if (skill.command === "sos") expect(markup).toBe("");
      else expect(markup, skill.command).toContain("<svg");
    }
  });
});
