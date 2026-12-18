import fs from "node:fs";
import path from "node:path";
import { PLAIN, SLASH_COMMANDS } from "./commands";
import { DEPLOYS } from "./deploys";
import { answered, expect, last, open, ready, run, test } from "./fixtures";

/**
 * The journeys a visitor takes, against the production build served like
 * GitHub Pages. Each test is a fresh browser context: never visited, nothing
 * stored, nothing cached.
 */

const pages = (() => {
  const xml = fs.readFileSync(path.join(DEPLOYS.old, "sitemap.xml"), "utf8");
  return [...xml.matchAll(/<loc>https:\/\/aclt\.dev([^<]*)<\/loc>/g)].map((m) => m[1]);
})();

test.describe("a shared link is a whole entry point", () => {
  test("homepage, then a command", async ({ page }) => {
    await open(page, "/");
    await run(page, "/payday");
    await expect(page).toHaveURL(/\/payday$/);
    const block = await answered(page, "/payday");
    await expect(block).toContainText(/payday/i);
  });

  test("a shared /coping link, then /underpaid and /payday, switching back and forth without a refresh", async ({ page }) => {
    await open(page, "/coping/?fbclid=IwAR0abc123&utm_source=messenger");
    for (const command of ["/underpaid", "/payday", "/underpaid", "/payday"]) {
      await run(page, command);
      await answered(page, command);
    }
    await expect(page.locator("main > article")).toHaveCount(5);
  });

  test("a shared /coping link, then every command there is", async ({ page }) => {
    test.slow();
    await open(page, "/coping/");
    for (const name of SLASH_COMMANDS) {
      if (name === "home") continue;
      await run(page, `/${name}`);
      if (name === "clear") {
        await expect(page.getByText("Session cleared.")).toBeVisible();
        continue;
      }
      await answered(page, `/${name}`);
    }
  });

  test("a shared /coping link, then plain words", async ({ page }) => {
    await open(page, "/coping/");
    for (const words of PLAIN) {
      await run(page, words);
      const block = await answered(page, words);
      await expect(block).not.toBeEmpty();
    }
  });

  test("the noodle effort and the personality don't get in a tool's way", async ({ page }) => {
    await open(page, "/coping/");
    await run(page, "/effort slow");
    await run(page, "/model unhinged");
    await run(page, "/underpaid");
    const block = await answered(page, "/underpaid");
    await expect(block).toHaveAttribute("data-effort", "slow");
    await expect(block).toHaveAttribute("data-model", "unhinged");
    await run(page, "/effort instant");
    await run(page, "/payday");
    await answered(page, "/payday");
  });

  test("back, forward and a hard refresh keep working", async ({ page }) => {
    await open(page, "/coping/");
    await run(page, "/underpaid");
    await answered(page, "/underpaid");
    await run(page, "/payday");
    await answered(page, "/payday");
    await page.goBack();
    await expect(page).toHaveURL(/\/underpaid$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/coping\/?$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/underpaid$/);
    await page.reload();
    await ready(page);
    await answered(page);
    await expect(page.locator("main")).toContainText("Loyalty Tax");
    await run(page, "/payday");
    await answered(page, "/payday");
  });

  test("a hidden command in a shared link", async ({ page }) => {
    await open(page, "/#noodles");
    await answered(page, "/noodles");
    await run(page, "/underpaid");
    await answered(page, "/underpaid");
  });
});

test.describe("/escape", () => {
  test("a guided plan, then a workplace's local days change it, offline-safe", async ({ page }) => {
    await open(page, "/escape");
    const settings = page.getByRole("button", { name: /^Work week and holidays/ });
    await expect(settings).toHaveCount(0);
    await page.getByRole("textbox", { name: "Vacation days you have left" }).fill("4");
    await page.getByRole("button", { name: /Choose my escape/ }).click();
    await page.getByRole("button", { name: /Get the most days away/ }).click();
    await expect(page.getByText(/days away/).first()).toBeVisible();
    await page.getByRole("button", { name: "Details & export" }).click();
    await expect(page.getByRole("heading", { name: /^(File |Nothing to file)/ })).toBeVisible();
    await page.getByRole("button", { name: /Adjust plan/ }).click();
    await expect(settings).toContainText("Philippine holidays");
    await settings.click();
    const search = page.getByRole("combobox", { name: /workplace/i });
    await search.fill("pasi");
    await search.press("Enter");
    await expect(settings).toContainText("Pasig's holidays too");
    await expect(page.getByText(/Araw ng Pasig/).first()).toBeVisible();
    await page.getByText("More ways to use your leave").click();
    // what it's worth is measured, not counted
    await expect(page.locator("section[aria-label='What else the plan turned up']")).toContainText(/Pasig adds/);
    // leaving the day out goes back to national holidays only for it
    await page.getByRole("checkbox").first().uncheck();
    await expect(page.locator("section[aria-label='What else the plan turned up']")).not.toContainText(/Pasig adds/);
  });

  test("the year is editable: take a date, see what it did, undo it, and fixed dates survive a change of strategy", async ({ page }) => {
    await open(page, "/escape");
    await page.getByRole("button", { name: "Skip to calendar" }).click();
    const year = page.getByRole("grid", { name: /The year, a row per month/ });
    await expect(year).toBeVisible();
    // a working day well ahead, not already in the plan
    const day = year.getByRole("gridcell", { name: /^Wednesday \d+ \w+ \d{4}, working day$/ }).nth(20);
    const label = (await day.getAttribute("aria-label"))!.replace(/, working day$/, "");
    await day.click();
    const inspector = page.getByRole("region", { name: "Selected dates" });
    await expect(inspector).toContainText(/working day/);
    await inspector.getByRole("button", { name: /Vacation leave/ }).click();
    await expect(year.getByRole("gridcell", { name: `${label}, file vacation leave, fixed by you` })).toBeVisible();
    await expect(page.getByText(/ taken\./)).toBeVisible();
    // a new strategy plans around it
    await page.getByRole("button", { name: /Adjust plan/ }).click();
    await page.getByRole("button", { name: /^Compare plans/ }).click();
    await page.getByRole("radio", { name: /one long break/ }).click();
    await expect(year.getByRole("gridcell", { name: `${label}, file vacation leave, fixed by you` })).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(year.getByRole("gridcell", { name: `${label}, working day` })).toBeVisible();
  });

  /** Sixteen days of a cool, grey, gently rainy forecast from Manila's today: Bed Rot weather, every day. */
  const drizzle = () => {
    const start = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Manila" }));
    const time = Array.from({ length: 16 }, (_, i) => {
      const d = new Date(Date.UTC(start.getFullYear(), start.getMonth(), start.getDate() + i));
      return d.toISOString().slice(0, 10);
    });
    const col = (v: number) => time.map(() => v);
    return {
      daily: {
        time,
        weather_code: col(61),
        temperature_2m_max: col(20),
        temperature_2m_min: col(15),
        apparent_temperature_max: col(20),
        precipitation_sum: col(6),
        precipitation_hours: col(8),
        precipitation_probability_max: col(80),
        sunshine_duration: col(3600),
        wind_speed_10m_max: col(10),
        wind_gusts_10m_max: col(20),
      },
    };
  };
  const bedRot = (page: import("@playwright/test").Page) =>
    page.addInitScript(() => {
      if (!localStorage.getItem("act.escape")) localStorage.setItem("act.escape", JSON.stringify({ weather: { where: "baguio", activity: "bedrot" } }));
    });

  test("the forecast suggests a date, accepting it is one undoable edit, and it survives a reload", async ({ page }) => {
    await bedRot(page);
    await page.route(/api\.open-meteo\.com\/v1\/forecast/, (route) => route.fulfill({ json: drizzle() }));
    await open(page, "/escape");
    await page.getByRole("button", { name: "Skip to calendar" }).click();
    const discover = page.getByRole("button", { name: /suspiciously convenient opportunit/ });
    await expect(discover).toBeVisible();
    await discover.click();
    const suggestion = page.getByRole("group", { name: /^Suggestion: / });
    await expect(suggestion).toBeVisible();
    // the four numbers, kept apart
    for (const term of ["days off in a row", "working days made days off", "days away, whole plan", "credits"]) await expect(suggestion.getByText(term, { exact: true })).toBeVisible();
    await expect(suggestion).toContainText(/3-day forecast|7-day forecast|extended outlook/);
    const year = page.getByRole("grid", { name: /The year, a row per month/ });
    const suggested = year.getByRole("gridcell", { name: /, suggested: / }).first();
    const label = (await suggested.getAttribute("aria-label"))!.replace(/, (working day|file \w+ leave).*$/, "");
    await suggestion.getByRole("button", { name: /^(Take|Move my leave)/ }).click();
    const fixed = year.getByRole("gridcell", { name: new RegExp(`^${label}, file \\w+ leave, fixed by you`) });
    await expect(fixed).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(fixed).toHaveCount(0);
    await page.getByRole("button", { name: "Redo" }).click();
    await expect(fixed).toBeVisible();
    await page.reload();
    await expect(year.getByRole("gridcell", { name: new RegExp(`^${label}, file \\w+ leave, fixed by you`) })).toBeVisible();
  });

  test("a forecast that can't be had leaves a whole plan and suggests nothing", async ({ page }) => {
    await bedRot(page);
    await page.route(/api\.open-meteo\.com/, (route) => route.abort("internetdisconnected"));
    await open(page, "/escape");
    await page.getByRole("button", { name: "Skip to calendar" }).click();
    await expect(page.getByRole("grid", { name: /The year, a row per month/ })).toBeVisible();
    await expect(page.getByText(/days away/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /suspiciously convenient/ })).toHaveCount(0);
  });
});

test.describe("every page is its own deep link", () => {
  for (const route of pages) {
    test(`${route} opens, hydrates and takes another command`, async ({ page }) => {
      const response = await open(page, route);
      expect(response?.status()).toBe(200);
      await answered(page);
      await expect(page.locator("main")).not.toBeEmpty();
      await run(page, route.startsWith("/payday") ? "/json" : "/payday");
      await answered(page);
    });
  }

  test("an unknown path is a real 404 that still runs commands", async ({ page }) => {
    const response = await page.goto("/blog/some-old-post");
    expect(response?.status()).toBe(404);
    await ready(page);
    await expect(page.locator("main")).toContainText(/not found/i);
    await run(page, "/underpaid");
    await answered(page, "/underpaid");
  });
});

test.describe("a deploy while the page is open", () => {
  test("with the old files kept, nothing notices", async ({ page, site }) => {
    await open(page, "/coping/");
    await page.evaluate(() => ((window as { stillHere?: boolean }).stillHere = true));
    site.deploy("retained");
    for (const command of ["/underpaid", "/payday", "/json", "/greet"]) {
      await run(page, command);
      await answered(page, command);
    }
    // the same page all along: no reload
    expect(await page.evaluate(() => (window as { stillHere?: boolean }).stillHere)).toBe(true);
  });

  test("without them, a page with nothing typed into it loads the new version by itself, once", async ({ page, site }) => {
    await open(page, "/coping/");
    site.deploy("next");
    const reloaded = page.waitForEvent("load");
    await run(page, "/underpaid");
    await reloaded;
    await ready(page);
    await expect(page).toHaveURL(/\/underpaid\/?$/);
    await answered(page);
    await expect(page.locator("main")).toContainText("Loyalty Tax");
    // and from the new version, everything works
    await run(page, "/payday");
    await answered(page, "/payday");
  });

  test("without them, a page holding a tool's work asks first", async ({ page, site }) => {
    await open(page, "/coping/");
    await run(page, "/json");
    await answered(page, "/json");
    site.deploy("next");
    await run(page, "/underpaid");
    const failure = last(page).locator('[data-failure="stale"]');
    await expect(failure).toContainText("aclt.dev was updated while this page was open.");
    await expect(failure).toContainText("Anything typed into the tools above will be cleared.");
    // no joke cooking line over the site's own failure
    await expect(last(page).locator('div[aria-hidden="true"][data-fresh]')).toBeHidden();
    // the prompt and the rest of the page still work meanwhile
    await run(page, "/help");
    await answered(page, "/help");
    await page.getByRole("button", { name: "load the new version" }).first().click();
    await ready(page);
    await answered(page);
    await expect(page.locator("main")).toContainText("Loyalty Tax");
  });

  test("a cache that keeps serving the old page doesn't cause a reload loop", async ({ page, site }) => {
    await open(page, "/coping/");
    site.deploy("stuck");
    let loads = 0;
    page.on("load", () => (loads += 1));
    await run(page, "/underpaid");
    // one reload, then it asks
    await expect(last(page).locator('[data-failure="stale"]')).toContainText("It was reloaded once already", { timeout: 15_000 });
    await page.waitForTimeout(1500);
    expect(loads).toBe(1);
  });
});

test.describe("a bad connection", () => {
  test("offline: says so, keeps the page working, and loads by itself once back", async ({ page, context }) => {
    await open(page, "/coping/");
    await context.setOffline(true);
    await run(page, "/underpaid");
    await expect(last(page).locator('[data-failure="network"]')).toContainText("the connection is down");
    // what is already here still works offline
    await run(page, "/help");
    await answered(page, "/help");
    await context.setOffline(false);
    await run(page, "/payday");
    await answered(page, "/payday");
    // the offline block retried by itself when the connection came back
    await expect(page.locator('[data-failure="network"]')).toHaveCount(0, { timeout: 15_000 });
  });

  test("a download that drops once is retried quietly", async ({ page }) => {
    await open(page, "/coping/");
    let dropped = 0;
    await page.route(/\/assets\/View-[^/?]+\.js$/, (route) => {
      dropped += 1;
      return dropped === 1 ? route.abort("connectionreset") : route.continue();
    });
    await run(page, "/underpaid");
    await answered(page, "/underpaid");
    expect(dropped).toBeGreaterThanOrEqual(1);
  });

  test("a download that keeps failing says so and offers a retry that works", async ({ page }) => {
    await open(page, "/coping/");
    let failing = true;
    await page.route(/\/assets\/View-[^/]+\.js(\?.*)?$/, (route) => (failing ? route.abort("connectionreset") : route.continue()));
    await run(page, "/underpaid");
    const failure = last(page).locator('[data-failure="asset"]');
    await expect(failure).toContainText("/underpaid didn’t finish downloading.");
    failing = false;
    await failure.getByRole("button", { name: "try again" }).click();
    await answered(page);
    await expect(last(page)).toContainText("Loyalty Tax");
  });

  test("a slow download says it is slow, then arrives", async ({ page }) => {
    await open(page, "/coping/");
    await page.route(/\/assets\/View-[^/]+\.js$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 7500));
      await route.continue();
    });
    await run(page, "/underpaid");
    await expect(last(page).getByText(/^Still downloading \/underpaid/)).toBeVisible({ timeout: 10_000 });
    await answered(page, "/underpaid");
  });
});

test.describe("greeting links", () => {
  test("a fresh one opens for someone who has never been here, then the terminal works", async ({ page, browser }) => {
    // what "Seal it and copy the link" puts on the clipboard, wherever the browser keeps it
    await page.addInitScript(() => {
      const copied = (text: string) => ((window as { copied?: string }).copied = text);
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => void copied(text), write: async () => {} } });
    });
    await open(page, "/greet/");
    await page.locator("textarea").first().fill("Alvin");
    await page.getByRole("button", { name: /seal it/i }).click();
    await page.waitForFunction(() => (window as { copied?: string }).copied);
    const link = /#\d+z?\.[A-Za-z0-9_-]{8,}/.exec((await page.evaluate(() => (window as { copied?: string }).copied)) ?? "")?.[0] ?? null;
    expect(link, "the sealed greeting's link").not.toBeNull();

    // somebody else, another browser, nothing in common
    const stranger = await browser.newContext({ baseURL: new URL(page.url()).origin });
    const theirs = await stranger.newPage();
    const errors: string[] = [];
    theirs.on("pageerror", (e) => errors.push(e.message));
    await theirs.goto(`/greet/${link}`);
    await expect(theirs.locator("body")).toContainText("Alvin");
    await expect(theirs).toHaveURL(/\/greet\/?$/);
    // a reload still shows it (it moved into this tab's history entry)
    await theirs.reload();
    await expect(theirs.locator("body")).toContainText("Alvin");
    // "make one back" leads to the greeting maker, and Back to the greeting
    await theirs.getByRole("link", { name: /make one back/ }).click();
    await ready(theirs);
    await expect(theirs.locator("#prompt")).toBeAttached();
    await theirs.goBack();
    await expect(theirs.locator("body")).toContainText("Alvin");
    await theirs.goForward();
    await ready(theirs);
    await run(theirs, "/underpaid");
    await answered(theirs, "/underpaid");
    await run(theirs, "/payday");
    await answered(theirs, "/payday");
    expect(errors).toEqual([]);
    await stranger.close();
  });

  for (const [label, fragment] of [
    ["damaged", "#2z.AAAAAAAAAAAAAAAAAAAA"],
    ["too large", `#2z.${"A".repeat(7000)}`],
    ["not a greeting", "#hello-there"],
    ["markup", `#2z.${encodeURIComponent("<img src=x onerror=alert(1)>")}`],
  ] as const) {
    test(`a ${label} link is handled, never run`, async ({ page }) => {
      await page.goto(`/greet/${fragment}`);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("body")).toBeVisible();
      expect(await page.evaluate(() => document.querySelectorAll("img[src='x']").length)).toBe(0);
      // whatever was in the link, the site goes on working
      await page.goto("/coping/");
      await ready(page);
      await run(page, "/underpaid");
      await answered(page, "/underpaid");
    });
  }
});

test.describe("nothing in a link is executed or trusted", () => {
  test("markup in the path or query is shown as text", async ({ page }) => {
    await page.goto(`/${encodeURIComponent("<img src=x onerror=window.__pwned=1>")}?q=<script>window.__pwned=1</script>`);
    await ready(page);
    expect(await page.evaluate(() => (window as { __pwned?: number }).__pwned)).toBeUndefined();
    await run(page, "/payday");
    await answered(page, "/payday");
  });

  test("a hash names a hidden command or nothing", async ({ page }) => {
    await open(page, "/#javascript:alert(1)");
    await page.waitForTimeout(900);
    await expect(page.locator("main > article")).toHaveCount(1);
    await open(page, "/#clear");
    await page.waitForTimeout(900);
    await expect(page.locator("main > article")).toHaveCount(1);
  });

  test("the terminal never navigates off the site", async ({ page, site }) => {
    await open(page, "/");
    for (const input of ["cd //evil.example", "/freeshit //evil.example", "/../../etc/passwd"]) {
      await run(page, input);
      await answered(page);
      expect(new URL(page.url()).origin).toBe(site.origin);
    }
  });
});
