/**
 * The offline copy's address, and what /privacy needs to see and drop it:
 * kept apart from offline.ts so /privacy doesn't carry the directory along.
 */

export const SW_URL = "/sos-sw.js";
export const SW_SCOPE = "/sos";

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
