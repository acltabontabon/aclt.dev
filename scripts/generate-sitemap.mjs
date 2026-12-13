import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, "dist");
const SITE_URL = "https://acltabontabon.com";

/**
 * The sitemap is every prerendered page in dist/, so a new command with a
 * page (or a new post, project or tag) is listed without touching this file.
 * Pages marked noindex (the 404) are left out, and so is the unlisted archive
 * of old posts (/blog, /tags): those pages keep working, they just aren't
 * promoted any more. Greeting links carry their
 * content in the URL fragment, which is never part of a page, so no
 * personal greeting can end up here.
 */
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

const UNLISTED = /^\/(blog|tags)\//;
const routes = ["/", ...pages(DIST).filter((route) => !UNLISTED.test(route)).sort()];

const urlsXml = routes.map((route) => `  <url><loc>${SITE_URL}${route}</loc></url>`).join("\n");

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>
`;

fs.writeFileSync(path.join(DIST, "sitemap.xml"), sitemap);
console.log(`Generated sitemap.xml with ${routes.length} routes`);
