// Vite supplies the asset URLs. React supplies the finished HTML for each
// command, including its metadata and the contents of lazy views.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { FORECAST_URL, RAIL_FEEDS } from "../src/skills/escape/endpoints.ts";
import { paths, render } from "../generated/renderer/prerender.js";

// GitHub Pages serves static HTML. Install the policy before any resource
// loads, hashing only the pre-paint script in Vite's trusted template.
const source = fs.readFileSync("dist/index.html", "utf8");
const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1) throw new Error("Expected one inline bootstrap script");
const digest = createHash("sha256").update(scripts[0][1].replace(/\r\n?/g, "\n")).digest("base64");
const policy = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  `script-src 'self' 'sha256-${digest}'`,
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'", // prerendered theme variables and layout
  `connect-src 'self' https://api.github.com ${FORECAST_URL} ${RAIL_FEEDS.map((feed) => feed.url).join(" ")}`,
  "img-src 'self' data: blob:",
  "media-src 'self' data:",
  "font-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
].join("; ");
const template = source.replace(/<meta charset="UTF-8"\s*\/?>/, `$&\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
if (template === source) throw new Error("Missing CSP insertion point");
const manifest = JSON.parse(fs.readFileSync("dist/.vite/manifest.json", "utf8"));
const root = '<div id="root"></div>';
if (!template.includes(root)) throw new Error("Missing terminal mount point");

// Only the active tool and its static imports are needed for first paint.
function assets(entry) {
  const seen = new Set(["index.html"]);
  const links = new Set();
  function visit(key) {
    if (seen.has(key)) return;
    seen.add(key);
    const chunk = manifest[key];
    if (!chunk) throw new Error("Missing client entry " + key);
    for (const dep of chunk.imports ?? []) visit(dep);
    for (const file of chunk.css ?? []) links.add(`<link rel="stylesheet" crossorigin href="/${file}">`);
    links.add(`<link rel="modulepreload" crossorigin href="/${chunk.file}">`);
  }
  if (entry) visit(entry);
  return [...links].join("\n");
}

if (Object.keys(manifest).some((key) => key.includes("sos/places/areas/") && manifest[key].isDynamicEntry)) {
  throw new Error("SOS requests must not identify individual areas");
}

// What /sos asks for only when it's needed (the outlines that turn a position
// into a city): named in its page, so its offline copy is whole or not at all
// (public/sos-sw.js).
const later = ["src/skills/sos/places/shapes.ts", "src/skills/sos/places/atlas.ts"].map((key) => {
  if (!manifest[key]) throw new Error("Missing SOS outlines " + key);
  return "/" + manifest[key].file;
});

// A project website may move off this domain. Catch stale same-site buttons
// in the rendered markup before shipping a link to the terminal’s 404 page.
const routes = new Set(paths);
const urls = [];
for (const route of paths) {
  const { html, entry } = await render(route);
  const document = /<head>([\s\S]*?)<\/head><body>([\s\S]*)<\/body>/.exec(html);
  if (!document || /<template id="B:|id="S:\d+"|\$RC\(/.test(html)) {
    throw new Error("Incomplete static HTML for " + route);
  }
  const [, head, body] = document;
  const canonical = "https://aclt.dev" + (route === "/" ? "/" : route + "/");
  const noindex = head.includes('name="robots" content="noindex');
  if (head.split("<title>").length !== 2 || head.split('name="description"').length !== 2 ||
      (!noindex && !head.includes(`rel="canonical" href="${canonical}"`)) || (route === "/404" && !noindex)) {
    throw new Error("Invalid metadata for " + route);
  }
  if (route.startsWith("/freeshit/")) {
    for (const [, href] of body.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
      const url = new URL(href, canonical);
      if (url.origin !== "https://aclt.dev") continue;
      if (!routes.has(url.pathname.replace(/\/$/, "") || "/") && !fs.existsSync(path.join("dist", url.pathname))) {
        throw new Error(`Broken project link on ${route}: ${href}`);
      }
    }
  }
  if (!noindex) urls.push(canonical);
  const extra = route === "/sos" ? `<meta name="sos-files" content="${later.join(" ")}"/>` : "";
  const page = template.replace("</head>", () => head + assets(entry) + extra + "</head>").replace(root, () => body);
  const file = route === "/404" ? "dist/404.html" : path.join("dist", route, "index.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, page);
}

// Which deployment is live, by its entry script. An open page compares it
// with its own to tell a newer deploy from a broken download
// (src/terminal/chunks.ts); scripts/retain-assets.mjs adds what it keeps.
const entry = manifest["index.html"]?.file;
if (!entry || !/^assets\/[\w.-]+\.js$/.test(entry)) throw new Error("Missing client entry script");
if (!fs.readFileSync("dist/index.html", "utf8").includes(`src="/${entry}"`)) throw new Error("Entry script not in the page");
fs.writeFileSync("dist/build.json", JSON.stringify({ entry: `/${entry}` }) + "\n");

fs.unlinkSync("dist/.vite/manifest.json");
fs.writeFileSync("dist/sitemap.xml", [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.sort().map((url) => `  <url><loc>${url}</loc></url>`),
  "</urlset>",
  "",
].join("\n"));
console.log(`Rendered ${paths.length} pages including 404.html, wrote ${urls.length} sitemap entries`);
