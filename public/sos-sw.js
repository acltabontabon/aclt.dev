/*
 * /sos, offline. Registered by the /sos page alone (src/skills/sos/offline.ts),
 * with the scope "/sos": it controls that page and nothing else on the site.
 *
 * What it keeps: the /sos page as it was prerendered (the whole directory is
 * in that HTML, call links included, so it works even before any script runs)
 * and every script, style, font and outline that page needs. Nothing about
 * the visitor: no positions, no messages, no requests to anyone but this site.
 *
 * All of it or none of it: a page is only replaced once every file it names
 * is here. A connection that drops halfway through a new version leaves the
 * old copy exactly as it was, which is the one that matters without a signal.
 *
 * The page: served from the copy at once when there is one, then refreshed
 * from the network in the background (the next visit gets the new one, and an
 * open page is told so when the numbers themselves changed). Assets: hashed file names, so cache first. A new
 * directory registers a new version of this worker, which fills a new cache
 * and drops the old one once it is in charge.
 */

// versioned by the directory's fingerprint, given when the page registers this worker
const VERSION = new URL(self.location.href).searchParams.get("v") || "0";
// Retire older caches that could contain place-specific filenames.
const CACHE = `sos-atlas-${VERSION}`;
const PAGE = "/sos/";
const OURS = /^sos-(?:atlas-)?[a-z0-9]{1,7}$/;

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
      for (const key of await caches.keys()) if (OURS.test(key) && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

// A host fallback or interrupted deploy can return HTTP 200 without a usable directory.
function directoryVersion(html) {
  if (!html.includes('href="tel:911"') || !/<\/html>\s*$/i.test(html)) return null;
  return /<meta[^>]+name="sos-directory"[^>]+content="([a-z0-9]{1,7})"/.exec(html)?.[1] ?? null;
}

/** Fetches the page and everything it names, and keeps them: the page last, and only if everything came. */
async function keepPage(cache) {
  const response = await fetch(PAGE, { cache: "no-cache" });
  if (response.status !== 200) throw new Error(`page: HTTP ${response.status}`);
  if (!/^text\/html(?:\s*;|$)/i.test(response.headers.get("content-type") || "")) throw new Error("Expected HTML");
  const html = await response.clone().text();
  if (!directoryVersion(html)) throw new Error("Incomplete SOS directory");
  const { needed, later } = assetsIn(html);
  await Promise.all(needed.map((url) => keep(cache, url)));
  // the first copy ever is worth having without its outlines: the numbers are what matter, and the next visit tries again
  const first = !(await cache.match(PAGE)) && !(await caches.keys()).some((key) => OURS.test(key) && key !== CACHE);
  const outlines = later.map((url) => keep(cache, url));
  await (first ? Promise.allSettled(outlines) : Promise.all(outlines));
  await cache.put(PAGE, response);
  await prune(cache, [...needed, ...later]);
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
  // what the page only asks for later (the outlines that turn a position into a city), named by scripts/postbuild.mjs
  const later = (/<meta[^>]+name="sos-files"[^>]+content="([^"]*)"/.exec(html)?.[1] ?? "").split(" ");
  const ours = (url) => url !== "" && publicAsset(new URL(url, self.location.origin).pathname);
  return { needed: [...urls].filter(ours), later: later.filter(ours) };
}

/** Keeps one file, or throws: whoever asked decides whether that matters. */
async function keep(cache, url) {
  const u = new URL(url, self.location.origin);
  if (u.origin !== self.location.origin || !publicAsset(u.pathname) || (await cache.match(u.pathname))) return;
  const response = await fetch(u.pathname);
  if (!response.ok) throw new Error(`${u.pathname}: HTTP ${response.status}`);
  await cache.put(u.pathname, response);
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  // the page lists what it actually loaded (lazy chunks the HTML doesn't name)
  if (data.type === "keep" && Array.isArray(data.urls)) {
    // extras: one that can't be had doesn't stop the rest
    event.waitUntil(caches.open(CACHE).then((cache) => Promise.allSettled(data.urls.filter((u) => typeof u === "string" && u.startsWith("/")).map((u) => keep(cache, u)))));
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

/** Fetches the page again; an open /sos page hears if its numbers changed, and offers a reload. A new build of the same directory is nobody's news. */
async function refreshPage() {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(PAGE);
  const before = cached ? await cached.text() : null;
  const html = await keepPage(cache);
  if (before !== null && directoryVersion(before) !== directoryVersion(html)) {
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
