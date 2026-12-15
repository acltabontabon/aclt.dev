/** Shared with /privacy, which doesn't need to load the emergency directory. */
export const SW_URL = "/sos-sw.js";
export const SW_SCOPE = "/sos";
export const OFFLINE_CHANGE = "act-sos-offline";

async function offlineFiles() {
  const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? [];
  const workers = registrations.filter((r) => new URL(r.scope).pathname === SW_SCOPE);
  const keys = typeof caches === "undefined" ? [] : await caches.keys();
  return { workers, copies: keys.filter((key) => /^sos-(?:atlas-)?[a-z0-9]{1,7}$/.test(key)) };
}

/** null means the browser denied access. Never report that as an empty cache. */
export async function hasOfflineCopy(): Promise<boolean | null> {
  try {
    const { workers, copies } = await offlineFiles();
    return workers.length > 0 || copies.length > 0;
  } catch {
    return null;
  }
}

export async function forgetOfflineCopy(): Promise<boolean> {
  try {
    const { workers, copies } = await offlineFiles();
    await Promise.all(workers.map((worker) => worker.unregister()));
    await Promise.all(copies.map((key) => caches.delete(key)));
    return (await hasOfflineCopy()) === false;
  } catch {
    return false;
  }
}
