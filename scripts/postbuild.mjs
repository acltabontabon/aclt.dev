// After `vite-react-ssg build`: what the prerendered pages and GitHub Pages
// need that the prerender doesn't do itself.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIST = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "dist");
const SITE_URL = "https://aclt.dev";

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const p = path.join(dir, entry.name);
    return entry.isDirectory() ? htmlFiles(p) : entry.name.endsWith(".html") ? [p] : [];
  });
}

/** The end of the element whose opening tag ends at `from`, counting nested <div>s. */
function closingDiv(html, from) {
  const tag = /<div\b|<\/div>/g;
  tag.lastIndex = from;
  for (let depth = 1, m; (m = tag.exec(html)); ) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) return m.index;
  }
  throw new Error("unbalanced <div> in an outlined Suspense segment");
}

/** The index just past the <!--/$--> that closes the Suspense boundary opened before `from`. */
function closingBoundary(html, from) {
  const marker = /<!--(\$|\$\?|\$!)-->|<!--\/\$-->/g;
  marker.lastIndex = from;
  for (let depth = 1, m; (m = marker.exec(html)); ) {
    depth += m[0] === "<!--/$-->" ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  throw new Error("unclosed Suspense boundary");
}

/**
 * React 19 moves a finished Suspense boundary out of line once a page passes
 * ~12 KB: the content waits in a hidden <div id="S:n"> at the end of the body
 * while the fallback ("Loading…") stands in its place, and an inline script
 * swaps them, throttled to the next reveal (up to ~300 ms after first paint).
 * Everything is ready when a page is prerendered, so do that swap here: the
 * page reads right without JavaScript and never flashes its fallback.
 */
function inlineBoundaries(html) {
  const calls = [...html.matchAll(/\$RC\("B:(\d+)","S:(\d+)"\)/g)];
  for (const [, b, segment] of calls) {
    const open = new RegExp(`<div hidden(?:="")? id="S:${segment}">`).exec(html);
    if (!open) throw new Error(`no segment S:${segment}`);
    const start = open.index + open[0].length;
    const end = closingDiv(html, start);
    const content = html.slice(start, end);
    html = html.slice(0, open.index) + html.slice(end + "</div>".length);

    const placeholder = `<!--$?--><template id="B:${b}"></template>`;
    const at = html.indexOf(placeholder);
    if (at < 0) throw new Error(`no boundary B:${b}`);
    html = html.slice(0, at) + "<!--$-->" + content + "<!--/$-->" + html.slice(closingBoundary(html, at + "<!--$?-->".length));
  }
  // React's reveal scripts, now with nothing left to do
  html = html.replace(/<script>requestAnimationFrame\(function\(\)\{\$RT=performance\.now\(\)\}\);<\/script>/g, "");
  html = html.replace(/<script>\$RB=\[\];[\s\S]*?<\/script>/g, "").replace(/<script>\$RC\("B:\d+","S:\d+"\)<\/script>/g, "");
  if (/<template id="B:|id="S:\d+"|\$RC\(/.test(html)) throw new Error("a Suspense boundary was left outlined");
  return html;
}

// 0. Every prerendered page, with its boundaries back in place.
let inlined = 0;
for (const file of htmlFiles(DIST)) {
  const html = fs.readFileSync(file, "utf8");
  if (!html.includes("$RC(")) continue;
  fs.writeFileSync(file, inlineBoundaries(html));
  inlined++;
}

// 1. GitHub Pages serves a literal /404.html for unknown paths. The build
//    (dirStyle: "nested") wrote it as dist/404/index.html like any other route.
const notFound = path.join(DIST, "404", "index.html");
if (!fs.existsSync(notFound)) throw new Error(`Expected ${notFound}: check the "404" route in src/routes.tsx`);
fs.copyFileSync(notFound, path.join(DIST, "404.html"));
fs.rmSync(path.dirname(notFound), { recursive: true, force: true });

// 2. The sitemap is every prerendered page, so a new page is listed without
//    touching this file. Pages marked noindex are left out. Greeting links
//    carry their content in the URL fragment, which is never part of a page.
function pages(dir, prefix = "/") {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const sub = path.join(dir, entry.name);
    const route = `${prefix}${entry.name}/`;
    const index = path.join(sub, "index.html");
    if (fs.existsSync(index) && !/<meta[^>]+name="robots"[^>]+noindex/i.test(fs.readFileSync(index, "utf8"))) found.push(route);
    found.push(...pages(sub, route));
  }
  return found;
}

const routes = ["/", ...pages(DIST).sort()];
const urls = routes.map((route) => `  <url><loc>${SITE_URL}${route}</loc></url>`).join("\n");
fs.writeFileSync(
  path.join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
);
console.log(`Inlined Suspense boundaries in ${inlined} pages; wrote 404.html and sitemap.xml (${routes.length} pages)`);
