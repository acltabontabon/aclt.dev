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
    caches: { open: async () => ({ put, keys: async () => [] }) },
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
