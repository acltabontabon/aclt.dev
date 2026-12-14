// Vite supplies the asset URLs. React supplies the finished HTML for each
// command, including its metadata and the contents of lazy views.
import fs from "node:fs";
import path from "node:path";
import { paths, render } from "../generated/renderer/prerender.js";

const template = fs.readFileSync("dist/index.html", "utf8");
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
  if (!noindex) urls.push(canonical);
  const page = template.replace("</head>", () => head + assets(entry) + "</head>").replace(root, () => body);
  const file = route === "/404" ? "dist/404.html" : path.join("dist", route, "index.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, page);
}

fs.unlinkSync("dist/.vite/manifest.json");
fs.writeFileSync("dist/sitemap.xml", [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.sort().map((url) => `  <url><loc>${url}</loc></url>`),
  "</urlset>",
  "",
].join("\n"));
console.log(`Rendered ${paths.length} pages including 404.html, wrote ${urls.length} sitemap entries`);
