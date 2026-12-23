import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { serve, type PagesServer } from "../scripts/serve-pages.mjs";
import { DEPLOYS, type Deploy } from "./deploys";

interface Site {
  origin: string;
  /** What the server hands out from now on: a deploy happening under an open page. */
  deploy(which: Deploy): void;
}

/**
 * Each worker serves the production build the way GitHub Pages does; each
 * test starts on the old deployment, in a fresh browser context (no storage,
 * no cache, no service worker: a recipient who has never been here).
 */
export const test = base.extend<{ site: Site; pageErrors: string[] }, { server: PagesServer }>({
  server: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, provide) => {
      const server = await serve({ port: 0, dir: DEPLOYS.old });
      await provide(server);
      await server.close();
    },
    { scope: "worker" },
  ],
  // automatic: every test starts on the old deployment, whether it deploys or not
  site: [
    async ({ server }, provide) => {
      server.use(DEPLOYS.old);
      await provide({ origin: server.origin, deploy: (which) => server.use(DEPLOYS[which]) });
    },
    { auto: true },
  ],
  baseURL: async ({ server }, provide) => provide(server.origin),
  // any uncaught error in the page fails the test that caused it
  pageErrors: [
    async ({ page }, provide) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await provide(errors);
      expect(errors, "uncaught errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** The response the terminal added last. */
export const last = (page: Page): Locator => page.locator("main > article").last();

/** Types into the prompt like a visitor and presses Enter. A tucked prompt is opened first. */
export async function run(page: Page, input: string) {
  const tucked = page.locator('button[aria-controls="terminal-prompt"][aria-expanded="false"]');
  const prompt = page.locator("#prompt");
  // one of the two is on screen once the last response has settled
  await expect(prompt.or(tucked).filter({ visible: true }).first()).toBeVisible();
  if (await tucked.isVisible()) {
    // a click scrolls to its target and presses in the same instant, and Safari judges that press by where the page
    // was before: go all the way first and let it land, so there is nothing left to scroll
    await tucked.evaluate((pill) => new Promise((landed) => {
      pill.scrollIntoView({ block: "center", behavior: "instant" });
      requestAnimationFrame(() => requestAnimationFrame(landed));
    }));
    await tucked.click();
  }
  await expect(prompt).toBeVisible();
  await prompt.fill(input);
  await prompt.press("Enter");
}

/** The last response finished loading, with no failure in it, and it answered what was asked. */
export async function answered(page: Page, input?: string) {
  const block = last(page);
  if (input !== undefined) await expect(block.locator("p").first()).toContainText(input);
  await expect(block.getByText(/^Kneading .*…$|^Still downloading/)).toHaveCount(0, { timeout: 15_000 });
  await expect(block.locator("[data-failure]")).toHaveCount(0);
  return block;
}

/** Waits until the terminal has hydrated: React owns the prompt, so typing reaches it. */
export async function ready(page: Page) {
  await page.waitForFunction(() => {
    const prompt = document.getElementById("prompt");
    return Boolean(prompt && Object.keys(prompt).some((key) => key.startsWith("__reactProps")));
  });
}

/** Opens a page as a first-time visitor would and waits for it to come alive. */
export async function open(page: Page, path: string) {
  const response = await page.goto(path);
  await ready(page);
  return response;
}
