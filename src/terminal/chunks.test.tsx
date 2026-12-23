// @vitest-environment jsdom
import { act, Suspense, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attempt, diagnose, entryOf, isFetchFailure, LoadError, page, reloadable, reloadedFor, reloadInto, retryUrl } from "./chunks";
import { ResponseBoundary } from "./Failure";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ORIGIN = "http://localhost:3000";
const RUNNING = "/assets/index-OLD11111.js";

// what the browsers actually throw when a chunk is missing or the connection drops
const CHROMIUM = new TypeError(`Failed to fetch dynamically imported module: ${ORIGIN}/assets/View-DR8LOViH.js`);
const SAFARI = new TypeError("Importing a module script failed.");
const FIREFOX = new TypeError(`error loading dynamically imported module: ${ORIGIN}/assets/View-DR8LOViH.js`);
const VITE_CSS = new Error("Unable to preload CSS for /assets/View-DR8LOViH.css");

function live(entry: string | null, { ok = true }: { ok?: boolean } = {}) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => (entry ? { entry } : {}) })));
}
function unreachable() {
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
}

beforeEach(() => {
  document.head.innerHTML = `<script type="module" crossorigin src="${RUNNING}"></script>`;
  history.replaceState(null, "", "/coping");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.head.innerHTML = "";
});

describe("telling a download failure from a bug", () => {
  it("recognises every browser's way of saying a module didn't arrive", () => {
    for (const error of [CHROMIUM, SAFARI, FIREFOX, VITE_CSS, new LoadError("asset", null)]) expect(isFetchFailure(error)).toBe(true);
  });
  it("leaves errors thrown by the module itself alone", () => {
    for (const error of [new TypeError("Cannot read properties of undefined (reading 'map')"), new SyntaxError("Unexpected token"), null, undefined, 42]) {
      expect(isFetchFailure(error)).toBe(false);
    }
  });
});

describe("retrying under a new name", () => {
  it("asks for the same built file under a fresh query", () => {
    expect(retryUrl(CHROMIUM, ORIGIN, 3)).toBe("/assets/View-DR8LOViH.js?retry=3");
    expect(retryUrl(FIREFOX, ORIGIN, 4)).toBe("/assets/View-DR8LOViH.js?retry=4");
  });
  it("never imports anything but this site's own scripts", () => {
    expect(retryUrl(SAFARI, ORIGIN, 1)).toBeNull();
    expect(retryUrl(new TypeError("Failed to fetch dynamically imported module: https://evil.example/assets/x.js"), ORIGIN, 1)).toBeNull();
    expect(retryUrl(new TypeError(`Failed to fetch dynamically imported module: ${ORIGIN}/greet/x.js`), ORIGIN, 1)).toBeNull();
    expect(retryUrl(VITE_CSS, ORIGIN, 1)).toBeNull();
    expect(retryUrl(new TypeError(`Failed to fetch dynamically imported module: ${ORIGIN}/assets/../x.js`), ORIGIN, 1)).toBeNull();
  });
  it("reads only a well-formed build file", () => {
    expect(entryOf({ entry: "/assets/index-ABC.js" })).toBe("/assets/index-ABC.js");
    for (const raw of [null, {}, { entry: "https://evil.example/x.js" }, { entry: "/assets/../index.js" }, { entry: 1 }]) expect(entryOf(raw)).toBeNull();
  });
});

describe("diagnosis", () => {
  it("calls a newer deployment stale, with the build that is live now", async () => {
    live("/assets/index-NEW22222.js");
    const found = await diagnose(CHROMIUM);
    expect(found.kind).toBe("stale");
    expect(found.latest).toBe("/assets/index-NEW22222.js");
  });
  it("calls the same deployment a broken download", async () => {
    live(RUNNING);
    expect((await diagnose(CHROMIUM)).kind).toBe("asset");
  });
  it("doesn't guess a deployment when the site has no build file (the dev server)", async () => {
    live(null, { ok: false });
    expect((await diagnose(CHROMIUM)).kind).toBe("asset");
  });
  it("calls an unreachable site the network", async () => {
    unreachable();
    expect((await diagnose(SAFARI)).kind).toBe("network");
  });
  it("trusts the browser when it says it is offline", async () => {
    live("/assets/index-NEW22222.js");
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect((await diagnose(CHROMIUM)).kind).toBe("network");
    vi.restoreAllMocks();
  });
});

describe("one quiet retry, and only when it can help", () => {
  it("retries a dropped download once on the same deployment", async () => {
    live(RUNNING);
    const load = vi.fn().mockRejectedValueOnce(SAFARI).mockResolvedValueOnce("module");
    await expect(attempt(load)).resolves.toBe("module");
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("gives up after that one retry", async () => {
    live(RUNNING);
    const load = vi.fn().mockRejectedValue(SAFARI);
    await expect(attempt(load)).rejects.toMatchObject({ kind: "asset" });
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("doesn't retry files a newer deployment no longer has", async () => {
    live("/assets/index-NEW22222.js");
    const load = vi.fn().mockRejectedValue(CHROMIUM);
    await expect(attempt(load)).rejects.toMatchObject({ kind: "stale" });
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("doesn't retry a module that failed as it ran, and doesn't dress it up", async () => {
    const bug = new TypeError("x is not a function");
    const load = vi.fn().mockRejectedValue(bug);
    await expect(attempt(load)).rejects.toBe(bug);
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe("a failed view isn't failed forever", () => {
  let root: Root;
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  const View: ComponentType<{ word: string }> = ({ word }) => <p data-view>{word}</p>;
  const loader = () => vi.fn<() => Promise<{ default: ComponentType<{ word: string }> }>>();
  // a download, its diagnosis and React's retry take a few turns of the event loop
  const flush = async () => {
    for (let i = 0; i < 5; i++) await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
  };
  const render = async (Loaded: ComponentType<{ word: string }>, reload?: () => { safe: boolean; lands: boolean; to?: string }) => {
    await act(async () =>
      root.render(
        <ResponseBoundary what="/json" reload={reload}>
          <Suspense fallback={<p>Loading…</p>}>
            <Loaded word="ready" />
          </Suspense>
        </ResponseBoundary>,
      ),
    );
    await flush();
  };
  const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);

  it("offers to try again when offline, and the next try downloads afresh", async () => {
    unreachable();
    const load = loader().mockRejectedValueOnce(CHROMIUM).mockResolvedValue({ default: View });
    const Loaded = reloadable(load);
    await render(Loaded);
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("/json hasn’t been downloaded yet, and the connection is down.");
    expect(host.querySelector('[data-failure="network"]')).not.toBeNull();
    await act(async () => button("try again")!.click());
    await flush();
    expect(host.querySelector("[data-view]")!.textContent).toBe("ready");
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("never loops when every download fails, however often it is retried", async () => {
    unreachable();
    const load = loader().mockRejectedValue(CHROMIUM);
    await render(reloadable(load));
    expect(load).toHaveBeenCalledTimes(1);
    for (let i = 2; i <= 4; i++) {
      await act(async () => button("try again")!.click());
      await flush();
      expect(load).toHaveBeenCalledTimes(i);
      expect(host.querySelector('[data-failure="network"]')).not.toBeNull();
    }
  });

  it("downloads afresh when the same command is run again in a new response", async () => {
    unreachable();
    const load = loader().mockRejectedValueOnce(CHROMIUM).mockResolvedValue({ default: View });
    const Loaded = reloadable(load);
    await render(Loaded);
    expect(host.querySelector('[data-failure="network"]')).not.toBeNull();
    await act(async () =>
      root.render(
        <>
          <ResponseBoundary what="/json">
            <Suspense fallback={null}>
              <Loaded word="first" />
            </Suspense>
          </ResponseBoundary>
          <ResponseBoundary what="/json">
            <Suspense fallback={null}>
              <Loaded word="again" />
            </Suspense>
          </ResponseBoundary>
        </>,
      ),
    );
    await flush();
    expect(host.querySelector("[data-view]")!.textContent).toBe("again");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("tries again by itself when the connection comes back", async () => {
    unreachable();
    const load = loader().mockRejectedValueOnce(CHROMIUM).mockResolvedValue({ default: View });
    await render(reloadable(load));
    await act(async () => window.dispatchEvent(new Event("online")));
    await flush();
    expect(host.querySelector("[data-view]")).not.toBeNull();
  });

  it("says a bug is a bug, and that it isn't the visitor's", async () => {
    const Broken = () => {
      throw new TypeError("x is not a function");
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    await render(reloadable<{ word: string }>(async () => ({ default: Broken })));
    const text = host.querySelector('[data-failure="runtime"]')!.textContent;
    expect(text).toContain("/json broke while opening.");
    expect(text).toContain("That’s a bug on this side, not something you typed.");
    vi.restoreAllMocks();
  });

  it("asks before loading a newer version when something on the page would be lost", async () => {
    live("/assets/index-NEW22222.js");
    const reload = vi.spyOn(page, "reload").mockImplementation(() => {});
    await render(reloadable(loader().mockRejectedValue(CHROMIUM)), () => ({ safe: false, lands: true }));
    const alert = host.querySelector('[data-failure="stale"]')!;
    expect(alert.textContent).toContain("aclt.dev was updated while this page was open.");
    expect(alert.textContent).toContain("Anything typed into the tools above will be cleared.");
    expect(reload).not.toHaveBeenCalled();
    await act(async () => button("load the new version")!.click());
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("goes to what was asked for, whatever was run since, and says to run it again only when it has no page", async () => {
    live("/assets/index-NEW22222.js");
    const reload = vi.spyOn(page, "reload").mockImplementation(() => {});
    await render(reloadable(loader().mockRejectedValue(CHROMIUM)), () => ({ safe: false, lands: false, to: "/json" }));
    expect(host.querySelector('[data-failure="stale"]')!.textContent).not.toContain("Then run /json again.");
    await act(async () => button("load the new version")!.click());
    expect(reload).toHaveBeenCalledWith("/json");

    await render(reloadable(loader().mockRejectedValue(CHROMIUM)), () => ({ safe: false, lands: false }));
    expect(host.querySelector('[data-failure="stale"]')!.textContent).toContain("will be cleared. Then run /json again.");
  });

  it("loads a newer version by itself once, when nothing would be lost, and never loops", async () => {
    live("/assets/index-NEW22222.js");
    const reload = vi.spyOn(page, "reload").mockImplementation(() => {});
    await render(reloadable(loader().mockRejectedValue(CHROMIUM)), () => ({ safe: true, lands: true }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reloadedFor("/assets/index-NEW22222.js")).toBe(true);
    expect(host.querySelector('[role="status"]')!.textContent).toContain("Loading the new version");
  });
});

describe("the reload guard", () => {
  it("remembers the deployment it reloaded into past a redirect that drops the history entry's state", () => {
    vi.spyOn(page, "reload").mockImplementation(() => {});
    sessionStorage.clear();
    // the page instance that reloads only ever does it once; this is the guard a fresh page reads
    expect(reloadedFor("/assets/index-THIRD333.js")).toBe(false);
    sessionStorage.setItem("act.reloaded", "/assets/index-THIRD333.js");
    history.replaceState(null, "", "/underpaid/");
    expect(reloadedFor("/assets/index-THIRD333.js")).toBe(true);
    expect(reloadedFor("/assets/index-FOURTH44.js")).toBe(false);
    // once per page, whatever the deployment
    expect(reloadInto("/assets/index-FOURTH44.js")).toBe(false);
    vi.restoreAllMocks();
  });

  it("falls back to the history entry when storage is refused", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    history.replaceState({ reloadedFor: "/assets/index-FIFTH555.js" }, "", "/coping");
    expect(reloadedFor("/assets/index-FIFTH555.js")).toBe(true);
    vi.restoreAllMocks();
  });
});
