import { useEffect, useState } from "react";
import { directoryVersion } from "./registry/registry";

/**
 * Keeping /sos for offline use: a service worker (public/sos-sw.js) with the
 * scope "/sos", registered only from here, so it never touches the rest of
 * the site. It keeps the prerendered page and the files it loaded; never
 * anything about the visitor. /privacy can drop it.
 */

export const SW_URL = "/sos-sw.js";
export const SW_SCOPE = "/sos";

export type Offline =
  /** Prerendering, or the first render: nothing is known. */
  | { kind: "unknown" }
  /** Not the published site (development): nothing is registered. */
  | { kind: "dev" }
  /** No service workers here (an old browser, a private window that refuses them). */
  | { kind: "unsupported" }
  | { kind: "saving" }
  /** `date`: when the kept copy was fetched, as the server dated it. */
  | { kind: "saved"; date: string | null }
  | { kind: "failed" };

/** Same-origin files this page has loaded: the lazy chunks the HTML doesn't name. */
function loadedFiles(): string[] {
  const files = performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name, location.href))
    .filter((url) => url.origin === location.origin && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/favicon/")))
    .map((url) => url.pathname);
  return [...new Set(files)];
}

function ask(worker: ServiceWorker): Promise<{ cached: boolean; date: string | null; version: string | null } | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      resolve(null);
    }, 4000);
    function onMessage(event: MessageEvent) {
      if (event.data?.type !== "status") return;
      window.clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("message", onMessage);
      resolve({ cached: Boolean(event.data.cached), date: event.data.date ?? null, version: event.data.version ?? null });
    }
    navigator.serviceWorker.addEventListener("message", onMessage);
    worker.postMessage({ type: "status" });
  });
}

function activeWorker(registration: ServiceWorkerRegistration): Promise<ServiceWorker | null> {
  if (registration.active) return Promise.resolve(registration.active);
  const worker = registration.installing ?? registration.waiting;
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") resolve(worker);
      if (worker.state === "redundant") resolve(null);
    });
  });
}

/** Registers the offline copy once the page is live, and says how it stands. Never blocks anything. */
export function useOfflineCopy(): { offline: Offline; online: boolean; updated: boolean } {
  const [offline, setOffline] = useState<Offline>({ kind: "unknown" });
  const [online, setOnline] = useState(true);
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) {
      setOffline({ kind: "dev" });
      return;
    }
    if (!("serviceWorker" in navigator) || !window.isSecureContext) {
      setOffline({ kind: "unsupported" });
      return;
    }
    let cancelled = false;
    let onlineAgain: (() => void) | null = null;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "updated") setUpdated(true);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    setOffline({ kind: "saving" });
    (async () => {
      try {
        // the directory's fingerprint versions the copy: new numbers, a new cache, the old one dropped
        const registration = await navigator.serviceWorker.register(`${SW_URL}?v=${directoryVersion()}`, { scope: SW_SCOPE });
        const worker = await activeWorker(registration);
        if (!worker) throw new Error("no worker");
        // the location outlines load only when asked for; fetch them now so offline location works too
        await import("./places/shapes").catch(() => undefined);
        worker.postMessage({ type: "keep", urls: loadedFiles() });
        const status = await ask(worker);
        if (cancelled) return;
        setOffline(status?.cached ? { kind: "saved", date: status.date } : { kind: "failed" });
        // this page came from the saved copy, and the copy has since been refreshed with a different directory
        if (status?.version && status.version !== directoryVersion()) setUpdated(true);
        // back online after a while away: look for a newer copy, without holding anything up
        onlineAgain = () => worker.postMessage({ type: "refresh" });
        window.addEventListener("online", onlineAgain);
      } catch {
        if (!cancelled) setOffline({ kind: "failed" });
      }
    })();
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("message", onMessage);
      if (onlineAgain) window.removeEventListener("online", onlineAgain);
    };
  }, []);

  return { offline, online, updated };
}

/** For /privacy: drop the offline copy and its worker. */
export async function forgetOfflineCopy(): Promise<boolean> {
  try {
    const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(registrations.filter((r) => new URL(r.scope).pathname.startsWith(SW_SCOPE)).map((r) => r.unregister()));
    for (const key of await caches.keys()) if (key.startsWith("sos-")) await caches.delete(key);
    return true;
  } catch {
    return false;
  }
}

export async function hasOfflineCopy(): Promise<boolean> {
  try {
    if (typeof caches === "undefined") return false;
    return (await caches.keys()).some((key) => key.startsWith("sos-"));
  } catch {
    return false;
  }
}
