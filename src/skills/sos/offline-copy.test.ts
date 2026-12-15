import { afterEach, expect, it, vi } from "vitest";
import { forgetOfflineCopy, hasOfflineCopy } from "./offline-copy";

afterEach(() => vi.unstubAllGlobals());

it("removes the directory worker and both generations of caches, leaving other apps alone", async () => {
  const keys = new Set(["sos-atlas-12af", "sos-abcd", "other"]);
  const registrations = new Set(["/sos", "/sos-other"]);
  vi.stubGlobal("caches", { keys: async () => [...keys], delete: async (key: string) => keys.delete(key) });
  vi.stubGlobal("navigator", {
    serviceWorker: {
      getRegistrations: async () => [...registrations].map((path) => ({
        scope: "https://aclt.dev" + path,
        unregister: async () => registrations.delete(path),
      })),
    },
  });
  expect(await hasOfflineCopy()).toBe(true);
  expect(await forgetOfflineCopy()).toBe(true);
  expect([...registrations]).toEqual(["/sos-other"]);
  expect([...keys]).toEqual(["other"]);
});

it("reports blocked or unsuccessful cleanup instead of claiming the directory is gone", async () => {
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("caches", { keys: async () => ["sos-atlas-12af"], delete: async () => false });
  expect(await forgetOfflineCopy()).toBe(false);
  vi.stubGlobal("caches", { keys: async () => { throw new Error("unavailable"); } });
  expect(await hasOfflineCopy()).toBeNull();
  expect(await forgetOfflineCopy()).toBe(false);
});
