import { devices } from "@playwright/test";
import { answered, expect, open, ready, run, test } from "./fixtures";
import { pages } from "./sitemap";

/**
 * What every page owes someone holding a phone, checked on all of them so a
 * new page or a new control can't quietly miss it.
 */

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 15"];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
test.skip(({ browserName }) => browserName === "firefox", "Firefox has no phone to pretend to be");

/** Runs in the page: everything wrong with it, in words. Empty is good. */
function faults(): string[] {
  const found: string[] = [];
  const root = document.documentElement;
  const name = (el: Element) => `<${el.tagName.toLowerCase()}> “${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}”`;
  const seen = (el: Element) => {
    const box = el.getBoundingClientRect();
    return box.width > 1.5 && box.height > 1.5 && getComputedStyle(el).visibility !== "hidden";
  };

  if (root.scrollWidth > root.clientWidth + 1) found.push(`scrolls sideways by ${root.scrollWidth - root.clientWidth}px`);

  // iOS zooms the whole page into a field smaller than this when it takes the focus, and never zooms back out
  for (const field of document.querySelectorAll("input:not([type=checkbox], [type=radio], [type=range], [type=file]), textarea, select"))
    if (seen(field) && parseFloat(getComputedStyle(field).fontSize) < 16) found.push(`zooms in when touched: ${name(field)} at ${getComputedStyle(field).fontSize}`);

  // a label, a description or a gradient that points at nothing does nothing, silently
  for (const el of document.querySelectorAll("*")) {
    for (const attribute of ["aria-labelledby", "aria-describedby", "aria-controls", "aria-owns", "aria-activedescendant", "for", "list"])
      for (const id of el.getAttribute(attribute)?.split(/\s+/).filter(Boolean) ?? [])
        // a control may name a popup that isn't open yet
        if (!document.getElementById(id) && !(attribute === "aria-controls" && el.getAttribute("aria-expanded") === "false")) found.push(`${attribute} points at nothing: ${name(el)}`);
    for (const attribute of ["fill", "stroke", "clip-path", "mask", "filter", "style"]) {
      const id = /url\(["']?#([^"')]+)/.exec(el.getAttribute(attribute) ?? "")?.[1];
      if (id && !document.getElementById(id)) found.push(`${attribute} points at nothing: ${name(el)}`);
    }
  }
  const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) found.push(`two elements share the id ${id}`);

  for (const control of document.querySelectorAll("button, a[href], input, textarea, select, [role=button], [role=tab]")) {
    const labelled = control.getAttribute("aria-label") || control.getAttribute("aria-labelledby") || control.getAttribute("title") || (control as HTMLInputElement).labels?.length;
    if (seen(control) && !control.closest("[aria-hidden=true]") && !labelled && !control.textContent?.trim()) found.push(`has no name: <${control.tagName.toLowerCase()} class="${control.getAttribute("class")}">`);
  }

  // drawings shrink with the screen; the words in them shouldn't
  const smallest = 9.9;
  for (const text of document.querySelectorAll<SVGTextElement>("svg text")) {
    const drawn = text.getScreenCTM();
    const size = drawn ? parseFloat(getComputedStyle(text).fontSize) * Math.hypot(drawn.a, drawn.b) : smallest;
    if (seen(text) && text.textContent?.trim() && size < smallest) found.push(`too small to read: ${name(text)} at ${size.toFixed(1)}px`);
  }
  return [...new Set(found)];
}

test.describe("on a phone, every page", () => {
  for (const route of [...pages, "/not/a/page"]) {
    test(`${route} fits, can be read and says what its controls are`, async ({ page }) => {
      await open(page, route);
      await answered(page);
      await expect.poll(() => page.evaluate(faults)).toEqual([]);
    });
  }
});

test("on a phone, the menu opens and closes without moving the page", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const prompt = page.locator("#prompt");
  await prompt.focus();
  const before = await page.evaluate(() => document.documentElement.scrollHeight);
  await prompt.fill("/");
  await expect(page.getByRole("listbox")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await prompt.fill("");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(before);
});

test("on a phone, a tool still fits once there is something in it", async ({ page }) => {
  await open(page, "/capitalism/");
  await page.getByPlaceholder("your pay").fill("45000");
  for (const lens of ["your time", "the year", "inflation", "a price", "a raise", "sources"]) {
    await page.getByRole("tab", { name: lens }).click();
    await expect.poll(() => page.evaluate(faults), { message: lens }).toEqual([]);
  }
  await run(page, "/underpaid nurse 45000");
  const block = await answered(page, "/underpaid nurse 45000");
  await expect(block).toContainText("Registered nurse");
  await expect(block.getByPlaceholder("your pay")).toHaveValue("45000");
  await expect.poll(() => page.evaluate(faults), { message: "/underpaid" }).toEqual([]);
});
