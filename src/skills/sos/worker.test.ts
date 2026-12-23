import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

const source = readFileSync(new URL("../../../public/sos-sw.js", import.meta.url), "utf8");
const directory = '<html><meta name="sos-directory" content="abc"/><a href="tel:911">Call</a></html>';

// Exercise the shipped classic worker with an in-memory cache and no network.
function install(html: string, type = "text/html; charset=utf-8") {
  const put = vi.fn();
  const skipWaiting = vi.fn();
  const listeners: Record<string, (event: { waitUntil: (job: Promise<void>) => void }) => void> = {};
  runInNewContext(source, {
    URL,
    self: {
      location: new URL("https://aclt.dev/sos-sw.js?v=abc"),
      addEventListener: (name: string, handler: typeof listeners[string]) => { listeners[name] = handler; },
      skipWaiting,
    },
    caches: { open: async () => ({ put, keys: async () => [], match: async () => undefined }), keys: async () => [] },
    fetch: async () => new Response(html, { headers: { "Content-Type": type } }),
  });
  let done!: Promise<void>;
  listeners.install({ waitUntil: (job) => { done = job; } });
  return { done, put, skipWaiting };
}

it.each([
  ["host fallback", "<html>Maintenance</html>", "text/html"],
  ["missing call link", directory.replace("tel:911", "#"), "text/html"],
  ["truncated page", directory.slice(0, -7), "text/html"],
  ["wrong content type", directory, "text/plain"],
])("keeps the previous offline directory on a successful HTTP response with %s", async (_, html, type) => {
  const worker = install(html, type);
  await expect(worker.done).rejects.toThrow();
  expect(worker.put).not.toHaveBeenCalled();
  expect(worker.skipWaiting).not.toHaveBeenCalled();
});

it("installs a complete directory and leaves the cached response readable", async () => {
  const worker = install(directory);
  await worker.done;
  expect(worker.put).toHaveBeenCalledWith("/sos/", expect.any(Response));
  expect(await worker.put.mock.calls[0][1].text()).toBe(directory);
  expect(worker.skipWaiting).toHaveBeenCalledOnce();
});

/**
 * The worker with a real (in-memory) cache holding a good copy, and a network
 * whose answers the test decides.
 */
function installed(network: (path: string) => Response | Error, before: [string, Response][] = [["/sos/", new Response(directory)], ["/assets/old.js", new Response("old")]]) {
  const kept = new Map<string, Response>(before);
  const cache = {
    match: async (key: string) => kept.get(key)?.clone(),
    put: async (key: string, response: Response) => void kept.set(key, response),
    keys: async () => [...kept.keys()].map((key) => new Request(`https://aclt.dev${key}`)),
    delete: async (request: Request) => kept.delete(new URL(request.url).pathname),
  };
  const told: string[] = [];
  const listeners: Record<string, (event: { data: unknown; waitUntil: (job: Promise<unknown>) => void }) => void> = {};
  runInNewContext(source, {
    URL,
    self: {
      location: new URL("https://aclt.dev/sos-sw.js?v=abc"),
      addEventListener: (name: string, handler: (typeof listeners)[string]) => {
        listeners[name] = handler;
      },
      clients: { matchAll: async () => [{ postMessage: (message: { type: string }) => told.push(message.type) }] },
    },
    caches: { open: async () => cache, keys: async () => ["sos-atlas-abc"] },
    fetch: async (path: string) => {
      const answer = network(path);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  });
  const refresh = async () => {
    let job: Promise<unknown> = Promise.resolve();
    listeners.message({ data: { type: "refresh" }, waitUntil: (p) => (job = p) });
    await job;
  };
  return { kept, told, refresh };
}
const html = (text: string) => new Response(text, { headers: { "Content-Type": "text/html" } });
const next = (version: string) =>
  `<html><meta name="sos-directory" content="${version}"/><meta name="sos-files" content="/assets/outlines.js"/><script src="/assets/new.js"></script><a href="tel:911">Call</a></html>`;

it.each([
  ["a script", "/assets/new.js"],
  ["the outlines", "/assets/outlines.js"],
])("keeps the whole old copy when the connection drops before %s has arrived", async (_, lost) => {
  const worker = installed((path) => (path === "/sos/" ? html(next("def")) : path === lost ? new Error("offline") : new Response("ok")));
  await worker.refresh();
  expect(await worker.kept.get("/sos/")!.clone().text()).toBe(directory);
  expect(worker.kept.has("/assets/old.js")).toBe(true);
  expect(worker.told).toEqual([]);
});

it("keeps the numbers on a first visit even when the outlines don't come", async () => {
  const worker = installed((path) => (path === "/sos/" ? html(next("abc")) : path === "/assets/outlines.js" ? new Error("offline") : new Response("ok")), []);
  await worker.refresh();
  expect([...worker.kept.keys()].sort()).toEqual(["/assets/new.js", "/sos/"]);
});

it("takes a new directory whole, outlines included, and says so", async () => {
  const worker = installed((path) => (path === "/sos/" ? html(next("def")) : new Response("ok")));
  await worker.refresh();
  expect(await worker.kept.get("/sos/")!.clone().text()).toBe(next("def"));
  expect([...worker.kept.keys()]).toEqual(expect.arrayContaining(["/assets/new.js", "/assets/outlines.js"]));
  expect(worker.told).toEqual(["updated"]);
});

it("says nothing about a new build with the same numbers", async () => {
  const worker = installed((path) => (path === "/sos/" ? html(next("abc")) : new Response("ok")));
  await worker.refresh();
  expect(await worker.kept.get("/sos/")!.clone().text()).toBe(next("abc"));
  expect(worker.told).toEqual([]);
});
