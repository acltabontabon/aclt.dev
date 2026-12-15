import { describe, expect, it } from "vitest";
import { cleanHistory, MAX_BYTES, plan, referencesIn, RETAIN_HOURS } from "./retain-assets.mjs";

const NOW = Date.parse("2026-12-15T08:00:00Z");
const hoursAgo = (h) => new Date(NOW - h * 3600e3).toISOString();

describe("what a built file refers to", () => {
  it("finds preload lists, imports, stylesheets' fonts and workers", () => {
    const js = `const d=["assets/View-AAA.js","assets/View-AAA.css"];import{a}from"./index-BBB.js";new URL(\`/assets/json.worker-CCC.js\`,import.meta.url)`;
    const css = `@font-face{src:url(/assets/geist-mono-latin-DDD.woff2)}`;
    expect(referencesIn(js).sort()).toEqual(["View-AAA.css", "View-AAA.js", "index-BBB.js", "json.worker-CCC.js"]);
    expect(referencesIn(css)).toEqual(["geist-mono-latin-DDD.woff2"]);
  });
  it("never yields a path", () => {
    expect(referencesIn(`"assets/../../etc/passwd.js" "./sub/dir.js" "/assets/.hidden.js"`)).toEqual([]);
  });
});

describe("reading the live history", () => {
  it("keeps only well-formed entries", () => {
    const raw = {
      version: 1,
      assets: {
        "View-AAA.js": { live: hoursAgo(1), bytes: 10 },
        "../evil.js": { live: hoursAgo(1), bytes: 10 },
        "View-BBB.js": { live: "yesterday-ish", bytes: 10 },
        "View-CCC.js": { live: hoursAgo(1), bytes: -1 },
        "View-DDD.js": "nope",
      },
    };
    expect(Object.keys(cleanHistory(raw))).toEqual(["View-AAA.js"]);
  });
  it("reads nothing from something else", () => {
    for (const raw of [null, "x", { version: 2, assets: {} }, { version: 1 }]) expect(cleanHistory(raw)).toEqual({});
  });
});

describe("what to keep", () => {
  const current = { "index-NEW.js": 100, "View-SAME.js": 50 };

  it("keeps the build being replaced and earlier files still inside the window", () => {
    const previous = {
      "View-RECENT.js": { live: hoursAgo(5), bytes: 20 },
      "View-OLD.js": { live: hoursAgo(RETAIN_HOURS + 1), bytes: 20 },
    };
    const { keep, history } = plan({ current, previous, crawled: { "index-LIVE.js": 90 }, now: NOW });
    expect(keep.map((k) => k.name)).toEqual(["index-LIVE.js", "View-RECENT.js"]);
    // the retained ones keep the moment they were last live; this build's are live now
    expect(history.assets["View-RECENT.js"].live).toBe(hoursAgo(5));
    expect(history.assets["index-LIVE.js"].live).toBe(new Date(NOW).toISOString());
    expect(history.assets["index-NEW.js"]).toEqual({ live: new Date(NOW).toISOString(), bytes: 100 });
    expect(history.assets["View-OLD.js"]).toBeUndefined();
  });

  it("never replaces a file this build has under the same name", () => {
    const { keep } = plan({ current, previous: { "View-SAME.js": { live: hoursAgo(1), bytes: 999 } }, now: NOW });
    expect(keep).toEqual([]);
  });

  it("spends the byte budget on the newest first", () => {
    const previous = {
      "a.js": { live: hoursAgo(1), bytes: 60 },
      "b.js": { live: hoursAgo(2), bytes: 60 },
      "c.js": { live: hoursAgo(3), bytes: 30 },
    };
    const { keep } = plan({ current, previous, now: NOW, maxBytes: 100 });
    expect(keep.map((k) => k.name)).toEqual(["a.js", "c.js"]);
  });

  it("has a budget that fits on GitHub Pages with room to spare", () => {
    expect(MAX_BYTES).toBeLessThanOrEqual(200 * 1024 * 1024);
  });
});
