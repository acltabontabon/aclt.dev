import { createElement, lazy, type ComponentType, type LazyExoticComponent } from "react";

/**
 * Loading the parts of the site that arrive on first use (each tool's view,
 * the eggs, release notes, the greeting stage), and saying honestly why one
 * didn't arrive.
 *
 * The usual reason is a deployment. Every build gives the lazy files new
 * names, so a page opened before a deploy asks for files the new deploy no
 * longer has (the deploy keeps the previous builds' files for a while,
 * scripts/retain-assets.mjs, but not forever). Retrying can't help then: the
 * old names are gone, and the only cure is the new page. Otherwise it is the
 * connection, or a download that broke on the way.
 *
 * Two browser habits shape this. React keeps a lazy component that failed
 * failed for good, so a failed view is replaced by a fresh one (`reloadable`).
 * And browsers remember a module that failed to load: importing the same URL
 * again fails at once without asking the network, so a retry asks for the
 * same file under a new query (`retryUrl`).
 */

export type LoadKind = "network" | "stale" | "asset";

/** A part of the site that couldn't be downloaded, and what was found out about why. */
export class LoadError extends Error {
  readonly kind: LoadKind;
  /** The entry script of the deployment now live, when it differs from this page's. */
  readonly latest?: string;
  constructor(kind: LoadKind, cause: unknown, latest?: string) {
    super(`Couldn't load part of the page (${kind})`, { cause });
    this.name = "LoadError";
    this.kind = kind;
    this.latest = latest;
  }
}

/**
 * What the browsers say when a module or its stylesheet couldn't be fetched:
 * Chromium, Safari, Firefox, and Vite's preload helper. Anything else thrown
 * by an import is the module itself failing as it ran.
 */
const FETCH_FAILURE = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Failed to load module script|NetworkError|Load failed/i;

export function isFetchFailure(error: unknown): boolean {
  if (error instanceof LoadError) return true;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : typeof error === "string" ? error : "";
  return FETCH_FAILURE.test(message);
}

/** Only ever this site's own built files. */
const ASSET = /^\/assets\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.js$/;

/**
 * The module a failed import named, under a new query so the browser asks
 * the network again. Only same-origin built files; null when the error names
 * none (Safari doesn't).
 */
export function retryUrl(error: unknown, origin: string, attempt: number): string | null {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const named = /(?:https?:\/\/[^\s'"]+|\/assets\/[^\s'"]+)/.exec(message)?.[0];
  if (!named) return null;
  let url: URL;
  try {
    url = new URL(named, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin || !ASSET.test(url.pathname)) return null;
  return `${url.pathname}?retry=${attempt}`;
}

/** The deployment this page came from: its entry script, as the HTML names it. Browser only. */
export function runningBuild(): string | null {
  if (typeof document === "undefined") return null;
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]');
  if (!script) return null;
  try {
    const path = new URL(script.src, window.location.href).pathname;
    return ASSET.test(path) ? path : null;
  } catch {
    return null;
  }
}

/** Reads /build.json's entry; null when there is none (the dev server) or it isn't one. */
export function entryOf(data: unknown): string | null {
  const entry = (data as { entry?: unknown } | null)?.entry;
  return typeof entry === "string" && ASSET.test(entry) ? entry : null;
}

/**
 * The deployment now live, asked of the site past every cache. Null when the
 * site doesn't say (the dev server, an old deploy); throws when the site
 * can't be reached.
 */
export async function latestBuild(): Promise<string | null> {
  const response = await fetch("/build.json", { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) return null;
  try {
    return entryOf(await response.json());
  } catch {
    return null;
  }
}

/** Why a download failed: the connection, a newer deployment, or the file itself. */
export async function diagnose(error: unknown): Promise<LoadError> {
  if (error instanceof LoadError) return error;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return new LoadError("network", error);
  let latest: string | null;
  try {
    latest = await latestBuild();
  } catch {
    return new LoadError("network", error);
  }
  const running = runningBuild();
  if (latest && running && latest !== running) return new LoadError("stale", error, latest);
  return new LoadError("asset", error);
}

let retries = 0;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One download, with one quiet retry when the site is reachable, on the same
 * deployment, and the file still failed: a dropped connection mid-download.
 * Never more than one, and never for a newer deployment (the file is gone).
 */
export async function attempt<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    // the module arrived and failed as it ran: that is a bug, not a download
    if (!isFetchFailure(error) || typeof window === "undefined") throw error;
    const found = await diagnose(error);
    if (found.kind !== "asset") throw found;
    await wait(400);
    const url = retryUrl(error, window.location.origin, ++retries);
    try {
      return url ? ((await import(/* @vite-ignore */ url)) as T) : await load();
    } catch (again) {
      if (!isFetchFailure(again)) throw again;
      throw found;
    }
  }
}

type Module<P> = { default: ComponentType<P> };

/**
 * Attempts are counted in generations. A view that failed stays failed for
 * the rest of its generation, so React's own immediate re-render after an
 * error shows the failure instead of starting another download (which, when
 * every download fails, would never end). A new generation starts when a
 * response is retried or a new response is created.
 */
let generation = 0;
export function freshAttempt(): void {
  generation += 1;
}

/**
 * React.lazy, but a failure isn't forever: the next attempt (a retry, the
 * same command run again) downloads afresh. While one is loading, every block
 * that shows it waits for the same download, and once it has arrived it is
 * never fetched again.
 */
export function reloadable<P extends object>(load: () => Promise<Module<P>>, name = "Lazy"): ComponentType<P> {
  let failedIn: number | null = null;
  let current = make();
  function make(): LazyExoticComponent<ComponentType<P>> {
    failedIn = null;
    const self: LazyExoticComponent<ComponentType<P>> = lazy(() =>
      attempt(load).catch((error: unknown) => {
        if (current === self) failedIn = generation;
        throw error;
      }),
    );
    return self;
  }
  const Reloadable = (props: P) => {
    if (failedIn !== null && failedIn < generation) current = make();
    return createElement(current, props);
  };
  Reloadable.displayName = `Reloadable(${name})`;
  return Reloadable;
}

/**
 * Which deployment this tab last reloaded into, so it never reloads in a
 * loop: in session storage (a file name, nothing about the visitor; gone with
 * the tab), and in the history entry too, for browsers that refuse storage.
 * Session storage is what survives the redirect from /underpaid to
 * /underpaid/ that a reload of a terminal URL goes through on GitHub Pages.
 */
const RELOADED = "act.reloaded";

/** Whether a reload has already been tried for this deployment. */
export function reloadedFor(latest: string): boolean {
  try {
    if (sessionStorage.getItem(RELOADED) === latest) return true;
  } catch {
    // storage refused: the history entry still knows
  }
  return (window.history.state as { reloadedFor?: unknown } | null)?.reloadedFor === latest;
}

/** Loading the page again; one place, so every way of doing it is the same. */
export const page = {
  /**
   * `to` is a response's own address, for when something else has been run
   * since. It goes in the address bar and is then reloaded, not visited: a
   * visit may be answered with the old page, from the browser's cache.
   */
  reload: (to?: string) => {
    if (to && to !== window.location.pathname.replace(/(.)\/+$/, "$1")) window.history.pushState(null, "", to);
    window.location.reload();
  },
};

let reloading = false;

/**
 * Loads the new deployment: once per deployment and tab, and once per page.
 * False when it was already tried, so the caller asks the visitor instead.
 */
export function reloadInto(latest: string): boolean {
  if (reloading || reloadedFor(latest)) return false;
  reloading = true;
  try {
    sessionStorage.setItem(RELOADED, latest);
  } catch {
    // the history entry below is the fallback
  }
  window.history.replaceState({ ...(window.history.state ?? {}), reloadedFor: latest }, "", window.location.href);
  page.reload();
  return true;
}
