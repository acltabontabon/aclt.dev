// Serves dist/ the way GitHub Pages does, for testing the production build:
// a directory answers with its index.html (and a path without the trailing
// slash is redirected to it), a missing file gets 404.html with a real 404
// status, and nothing falls back to the homepage. `vite preview` is an SPA
// server and answers a missing chunk with index.html, which hides exactly the
// failures a stale deployment causes.
//
//   node scripts/serve-pages.mjs [port] [dir]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".webmanifest": "application/manifest+json",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
};

/**
 * Starts the server; resolves once it is listening, with its origin and a way
 * to switch what it serves (a deploy, in a test).
 */
export async function serve({ port = 4321, dir = "dist" } = {}) {
  let root = path.resolve(dir);
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      pathname = "/404";
    }
    const file = path.join(root, pathname);
    if (file !== root && !file.startsWith(root + path.sep)) return send(response, 404, path.join(root, "404.html"));
    let stat = fs.statSync(file, { throwIfNoEntry: false });
    if (stat?.isDirectory()) {
      if (!pathname.endsWith("/")) {
        response.writeHead(301, { location: `${url.pathname}/${url.search}` });
        return response.end();
      }
      const index = path.join(file, "index.html");
      stat = fs.statSync(index, { throwIfNoEntry: false });
      return stat ? send(response, 200, index) : send(response, 404, path.join(root, "404.html"));
    }
    if (stat?.isFile()) return send(response, 200, file);
    return send(response, 404, path.join(root, "404.html"));
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address();
  return {
    origin: `http://127.0.0.1:${typeof address === "object" && address ? address.port : port}`,
    /** Serve another directory from now on. */
    use(next) {
      root = path.resolve(next);
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function send(response, status, file) {
  const body = fs.existsSync(file) ? fs.readFileSync(file) : Buffer.from("Not found");
  response.writeHead(status, {
    "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
    "cache-control": "max-age=600",
  });
  response.end(body);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const site = await serve({ port: Number(process.argv[2] ?? 4321), dir: process.argv[3] ?? "dist" });
  console.log(`Serving ${process.argv[3] ?? "dist"} like GitHub Pages at ${site.origin}`);
}
