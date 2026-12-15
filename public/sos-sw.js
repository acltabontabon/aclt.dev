/*
 * /sos, offline. Registered by the /sos page alone (src/skills/sos/offline.ts),
 * with the scope "/sos": it controls that page and nothing else on the site.
 *
 * What it keeps: the /sos page as it was prerendered (the whole directory is
 * in that HTML, call links included, so it works even before any script runs)
 * and the scripts, styles and font that page loaded. Nothing about the
 * visitor: no positions, no messages, no requests to anyone but this site.
 *
 * The page: served from the copy at once when there is one, then refreshed
 * from the network in the background (the next visit gets the new one, and an
 * open page is told so). Assets: hashed file names, so cache first. A new
 * directory registers a new version of this worker, which fills a new cache
 * and drops the old one once it is in charge.
 */

// versioned by the directory's fingerprint, given when the page registers this worker
const VERSION = new URL(self.location.href).searchParams.get("v") || "0";
// Retire older caches that could contain place-specific filenames.
const CACHE = `sos-atlas-${VERSION}`;
const PAGE = "/sos/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await keepPage(cache);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (/^sos-(?:atlas-)?[a-z0-9]{1,7}$/.test(key) && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

// A host fallback or interrupted deploy can return HTTP 200 without a usable directory.
function directoryVersion(html) {
  if (!html.includes('href="tel:911"') || !/<\/html>\s*$/i.test(html)) return null;
  return /<meta[^>]+name="sos-directory"[^>]+content="([a-z0-9]{1,7})"/.exec(html)?.[1] ?? null;
}

/** Fetches the page and everything it names, and keeps them. */
async function keepPage(cache) {
  const response = await fetch(PAGE, { cache: "no-cache" });
  if (response.status !== 200) throw new Error(`page: HTTP ${response.status}`);
  if (!/^text\/html(?:\s*;|$)/i.test(response.headers.get("content-type") || "")) throw new Error("Expected HTML");
  const html = await response.clone().text();
  if (!directoryVersion(html)) throw new Error("Incomplete SOS directory");
  const assets = assetsIn(html);
  await keep(cache, assets);
  await cache.put(PAGE, response);
  await prune(cache, assets);
  return html;
}

/** Old builds' files pile up one deploy at a time; past a limit, keep only what the current page names. */
async function prune(cache, current) {
  const keys = await cache.keys();
  if (keys.length <= 150) return;
  const wanted = new Set([PAGE, ...current]);
  await Promise.all(keys.map((request) => (wanted.has(new URL(request.url).pathname) ? null : cache.delete(request))));
}

function assetsIn(html) {
  const urls = new Set();
  for (const match of html.matchAll(/(?:src|href)="(\/[^"#?]+\.(?:js|css|woff2|png|svg|json))"/g)) urls.add(match[1]);
  return [...urls];
}

async function keep(cache, urls) {
  await Promise.all(
    urls.map(async (url) => {
      try {
        const u = new URL(url, self.location.origin);
        if (u.origin !== self.location.origin || !publicAsset(u.pathname)) return;
        if (await cache.match(u.pathname)) return;
        const response = await fetch(u.pathname);
        if (response.ok) await cache.put(u.pathname, response);
      } catch {
        // one missing file must not stop the rest
      }
    }),
  );
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  // the page lists what it actually loaded (lazy chunks the HTML doesn't name)
  if (data.type === "keep" && Array.isArray(data.urls)) {
    event.waitUntil(caches.open(CACHE).then((cache) => keep(cache, data.urls.filter((u) => typeof u === "string" && u.startsWith("/")))));
  }
  if (data.type === "refresh") {
    event.waitUntil(refreshPage().catch(() => {}));
  }
  if (data.type === "status" && event.source) {
    // what is kept, when it was fetched, and which directory it holds (the page compares that with its own)
    event.waitUntil(
      (async () => {
        const page = await (await caches.open(CACHE)).match(PAGE);
        const version = page ? directoryVersion(await page.text()) : null;
        event.source.postMessage({ type: "status", cached: Boolean(version), date: page ? page.headers.get("date") : null, version });
      })(),
    );
  }
});

function publicAsset(path) {
  return path.startsWith("/assets/") || path.startsWith("/favicon/");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (!/^\/sos\/?$/.test(url.pathname)) return;
    event.respondWith(page(event));
    return;
  }
  if (publicAsset(url.pathname)) {
    event.respondWith(asset(request, url.pathname));
  }
});

/** Fetches the page again; an open /sos page hears if it changed, and offers a reload. */
async function refreshPage() {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(PAGE);
  const before = cached ? await cached.text() : null;
  const html = await keepPage(cache);
  if (before !== null && before !== html) {
    // nothing changes under the visitor's finger: they choose when
    for (const client of await self.clients.matchAll({ type: "window" })) client.postMessage({ type: "updated" });
  }
}

async function page(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(PAGE);
  const fresh = refreshPage();
  if (cached) {
    event.waitUntil(fresh.catch(() => {}));
    return cached;
  }
  try {
    await fresh;
    return (await cache.match(PAGE)) || fetch(event.request);
  } catch {
    return fetch(event.request);
  }
}

async function asset(request, path) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(path);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(path, response.clone()).catch(() => {});
  return response;
}
