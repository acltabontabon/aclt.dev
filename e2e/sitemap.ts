import fs from "node:fs";
import path from "node:path";
import { DEPLOYS } from "./deploys";

/** Every page the build made, from its own sitemap. */
export const pages = (() => {
  const xml = fs.readFileSync(path.join(DEPLOYS.old, "sitemap.xml"), "utf8");
  return [...xml.matchAll(/<loc>https:\/\/aclt\.dev([^<]*)<\/loc>/g)].map((m) => m[1]);
})();
