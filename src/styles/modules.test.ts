import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(import.meta.dirname, "..");
const modules = fs.readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".module.css"));

/** The selectors of a stylesheet's outermost rules. */
function outermost(css: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let text = "";
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (ch === "{") {
      if (depth++ === 0) found.push(text.trim());
      text = "";
    } else if (ch === "}") {
      depth--;
      text = "";
    } else if (depth === 0) text = ch === ";" ? "" : text + ch;
  }
  return found;
}

describe("the style modules", () => {
  /*
   * Two rules for one class in one module are one class to the browser: it
   * gets both, and whoever adds the second rarely knows of the first. It has
   * happened here (a decorative line hid itself, a menu lost its place).
   */
  it.each(modules)("%s gives each class one rule of its own", (file) => {
    const own = outermost(fs.readFileSync(path.join(src, file), "utf8")).filter((selector) => /^\.[\w-]+$/.test(selector));
    expect(own.filter((selector, i) => own.indexOf(selector) !== i)).toEqual([]);
  });
});
