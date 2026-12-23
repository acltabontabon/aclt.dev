import type { Page } from "@playwright/test";
import { PLAIN, SLASH_COMMANDS } from "./commands";
import { answered, expect, last, open, ready, run, test } from "./fixtures";
import { pages } from "./sitemap";

/**
 * The journeys a visitor takes, against the production build served like
 * GitHub Pages. Each test is a fresh browser context: never visited, nothing
 * stored, nothing cached.
 */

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
  const answerOf = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "The answer" });
  /** The first working day on the calendar that can still be chosen. */
  const workingDay = (page: import("@playwright/test").Page) => page.locator('[role="gridcell"][aria-label*=", working day"]:not([aria-disabled])').first();

  test("a first visit gets an answer on the calendar; saving, undoing and reloading keep dates and plan together", async ({ page }) => {
    await open(page, "/escape");
    const answer = answerOf(page);
    await expect(page.getByRole("grid")).toBeVisible();
    await expect(page.getByText("Already have dates? Tap them on the calendar.")).toBeVisible();
    // one recommendation and one action; when this month has nothing left, the next useful one is offered, never switched to
    const add = answer.getByRole("button", { name: /^Add .+ to plan$/ });
    const look = answer.getByRole("button", { name: /^Look at / });
    await expect(add.or(look)).toBeVisible();
    if (await look.isVisible()) await look.click();
    await expect(page.getByRole("gridcell", { name: /leave, not saved yet/ }).first()).toBeVisible();
    await add.click();
    await expect(answer).toContainText("Saved to your plan");
    const saved = page.getByRole("gridcell", { name: /saved in your plan/ });
    await expect(saved).toHaveCount(1);
    const plan = page.getByRole("region", { name: "My plan" });
    await expect(plan).toContainText("1 leave day to file");
    await expect(plan).toContainText("Vacation leave 4 of 5");
    await plan.getByRole("button", { name: "Undo" }).click();
    await expect(saved).toHaveCount(0);
    await expect(plan).toContainText("Vacation leave 5 of 5");
    await plan.getByRole("button", { name: "Redo" }).click();
    await expect(saved).toHaveCount(1);
    await page.reload();
    await expect(page.getByRole("gridcell", { name: /saved in your plan/ })).toHaveCount(1);
    await expect(answerOf(page)).toContainText("In your plan");
    await expect(page.getByRole("region", { name: "My plan" }).getByRole("button", { name: "Copy dates" })).toBeVisible();
  });

  test("any date can be tapped: a preview that saves nothing, a date to avoid, and the whole stretch as a preview", async ({ page }) => {
    await open(page, "/escape");
    const day = workingDay(page);
    test.skip((await day.count()) === 0, "no working day left on this month's calendar today");
    const label = (await day.getAttribute("aria-label"))!.split(",")[0];
    await day.click();
    const answer = answerOf(page);
    await expect(answer.getByRole("button", { name: /^Add \w+ to plan$/ })).toBeVisible();
    await expect(page.getByRole("gridcell", { name: new RegExp(`^${label}.*leave, not saved yet`) })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("act.escape"))).toBeNull();
    await answer.getByRole("button", { name: /^Never suggest leave on/ }).click();
    await expect(page.getByRole("gridcell", { name: new RegExp(`^${label}.*avoiding leave`) })).toBeVisible();
    await expect(page.getByRole("region", { name: "My plan" })).toContainText("Avoiding:");
    // the other month is one jump away, and the avoided date is still there on the way back
    await page.getByRole("button", { name: /^When: / }).click();
    await page.getByRole("group", { name: "When" }).getByRole("button", { name: "Next 12 months" }).click();
    await expect(answer).toContainText("a preview");
    await expect(page.getByRole("group", { name: "The months, at a glance" })).toBeVisible();
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem("act.escape")))!).fixed.pins).toEqual([]);
  });

  test("leave is a number behind one control, and a workplace's local days join the calendar", async ({ page }) => {
    await open(page, "/escape");
    await page.getByRole("button", { name: "Leave & preferences" }).click();
    const prefs = page.getByRole("region", { name: "Leave and preferences" });
    await prefs.getByRole("button", { name: /^Leave/ }).click();
    const vacation = page.getByRole("textbox", { name: "Vacation days you have left" });
    await vacation.fill("4");
    await vacation.press("Tab");
    await expect(prefs.getByRole("button", { name: /^Leave/ })).toContainText("4 vacation");
    const week = prefs.getByRole("button", { name: /^Work week/ });
    await expect(week).toContainText("Philippine holidays");
    await week.click();
    const search = page.getByRole("combobox", { name: /workplace/i });
    await search.fill("pasi");
    await search.press("Enter");
    await expect(week).toContainText("Pasig's holidays too");
    await expect(page.getByText(/Araw ng Pasig/).first()).toBeVisible();
    // and what the answer counts on is said under the question
    await expect(page.getByText("Using 4 vacation days, a Mon–Fri week and Pasig's holidays too.")).toBeVisible();
  });

  /** Sixteen days of one forecast from Manila's today. */
  const forecastOf = (code: number, rain: number) => {
    const start = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Manila" }));
    const time = Array.from({ length: 16 }, (_, i) => {
      const d = new Date(Date.UTC(start.getFullYear(), start.getMonth(), start.getDate() + i));
      return d.toISOString().slice(0, 10);
    });
    const col = (v: number) => time.map(() => v);
    return {
      daily: {
        time,
        weather_code: col(code),
        temperature_2m_max: col(20),
        temperature_2m_min: col(15),
        apparent_temperature_max: col(20),
        precipitation_sum: col(rain),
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

  test("severe weather in the forecast is said plainly beside the dates, and never moves anything", async ({ page }) => {
    await bedRot(page);
    await page.route(/api\.open-meteo\.com\/v1\/forecast/, (route) => route.fulfill({ json: forecastOf(95, 6) }));
    await open(page, "/escape");
    const day = workingDay(page);
    test.skip((await day.count()) === 0, "no working day left on this month's calendar today");
    await expect(page.getByRole("gridcell", { name: /forecast: thunderstorms/ }).first()).toBeVisible();
    await day.click();
    const answer = answerOf(page);
    await expect(answer.getByRole("note")).toContainText("thunderstorms");
    await expect(answer.getByRole("link", { name: "PAGASA" })).toBeVisible();
    await answer.getByRole("button", { name: /^Add \w+ to plan$/ }).click();
    await expect(page.getByRole("gridcell", { name: /saved in your plan/ })).toHaveCount(1);
    await expect(answer.getByRole("note")).toContainText("Nothing has been moved");
  });

  test("a forecast that can't be had leaves the calendar and its answer whole", async ({ page }) => {
    await bedRot(page);
    await page.route(/api\.open-meteo\.com/, (route) => route.abort("internetdisconnected"));
    await open(page, "/escape");
    await expect(page.getByRole("grid")).toBeVisible();
    await expect(answerOf(page)).not.toBeEmpty();
    await expect(page.getByRole("gridcell", { name: /forecast:/ })).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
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
    await expect(page).toHaveURL(/\/help\/?$/);
    // what was asked for, not what was run since
    await page.getByRole("button", { name: "load the new version" }).first().click();
    await expect(page).toHaveURL(/\/underpaid\/?$/);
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
  // what the page puts on the clipboard, wherever the browser keeps it
  const watchClipboard = (page: Page) =>
    page.addInitScript(() => {
      const copied = (text: string) => ((window as { copied?: string }).copied = text);
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => void copied(text), write: async () => {} } });
    });
  const copiedLink = async (page: Page) => {
    await page.waitForFunction(() => (window as { copied?: string }).copied);
    const text = await page.evaluate(() => {
      const w = window as { copied?: string };
      const was = w.copied;
      delete w.copied;
      return was ?? "";
    });
    return /#\d+z?\.[A-Za-z0-9_-]{8,}/.exec(text)?.[0] ?? "";
  };

  test("two in the same tab are two cards, and either one can be copied to keep", async ({ page }) => {
    await watchClipboard(page);
    const seal = async (name: string) => {
      await open(page, "/greet/");
      await page.locator("[data-art-name]").fill(name);
      await page.getByRole("button", { name: /seal it/i }).click();
      return copiedLink(page);
    };
    const first = await seal("Alvin");
    await page.goto("/coping/");
    const second = await seal("Bea");
    await page.goto("/coping/");
    const heading = page.getByRole("heading", { level: 1 });
    await page.goto(`/greet/${first}`);
    await expect(heading).toHaveText("For Alvin");
    // pasted over the first: the browser changes only what comes after the #
    await page.evaluate((hash) => window.location.assign(`/greet/${hash}`), second);
    await expect(heading).toHaveText("For Bea");
    await expect(page).toHaveURL(/\/greet\/?$/);
    await page.getByRole("button", { name: /copy this card/ }).click();
    expect(await copiedLink(page)).toBe(second);
    await page.goBack();
    await expect(heading).toHaveText("For Alvin");
  });

  test("losing the connection doesn't lose the seal", async ({ page, context }) => {
    await watchClipboard(page);
    // the sentence table never arrives, as if the connection went while the words were being written
    await page.route(/\/assets\/0\d\d-/, (route) => route.abort());
    await open(page, "/greet/");
    await page.locator("[data-art-name]").fill("Alvin");
    await context.setOffline(true);
    await page.getByRole("button", { name: /seal it/i }).click();
    const link = await copiedLink(page);
    expect(link).not.toBe("");
    await context.setOffline(false);
    await page.unroute(/\/assets\/0\d\d-/);
    await page.goto("/coping/");
    await page.goto(`/greet/${link}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("For Alvin");
  });

  test("a fresh one opens for someone who has never been here, then the terminal works", async ({ page, browser }) => {
    await watchClipboard(page);
    await open(page, "/greet/");
    await page.locator("textarea").first().fill("Alvin");
    await page.getByRole("button", { name: /seal it/i }).click();
    const link = await copiedLink(page);
    expect(link, "the sealed greeting's link").not.toBe("");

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
