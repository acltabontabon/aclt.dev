/**
 * Writes src/skills/sos/places/shapes.ts: the outlines /sos uses to turn a
 * position into a place, entirely in the browser. Metro Manila's cities and
 * municipality at medium resolution, the country's regions much coarser.
 *
 * The cities are drawn from their own barangays (places/areas), not from the
 * source's city outlines: those still had Bonifacio Global City and the
 * EMBO barangays in Makati while the barangays were already Taguig's, so a
 * position there was given the wrong city's numbers. Drawn from the same
 * barangays, the two can't disagree. To redraw only the cities from the
 * committed barangays, without the source maps:
 *
 *   node scripts/sos-shapes.mjs --cities
 *
 * Source: faeldon/philippines-json-maps (MIT), built from OCHA's COD-AB
 * boundaries by NAMRIA and PSA (CC BY-IGO), with PSA's PSGC codes. Clone it
 * (or download its latest/geojson) and point this at that folder:
 *
 *   node scripts/sos-shapes.mjs path/to/philippines-json-maps/latest
 *
 * The output is committed; the GeoJSON is not.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, "src/skills/sos/places/shapes.ts");
const AREAS = path.join(ROOT, "src/skills/sos/places/areas");
const dir = process.argv[2];
if (!dir) {
  console.error("usage: node scripts/sos-shapes.mjs path/to/philippines-json-maps/latest | --cities");
  process.exit(1);
}
if (dir === "--cities") {
  const now = fs.readFileSync(OUT, "utf8");
  const list = citiesFromBarangays();
  const next = now
    .replace(/export const CITY_SHAPES: Shape\[\] = .*;/, () => `export const CITY_SHAPES: Shape[] = ${JSON.stringify(list)};`)
    .replace(/(16 cities and 1 municipality)[^*]*\*\//, () => `16 cities and 1 municipality, drawn from their barangays (${points(list)} points). */`);
  fs.writeFileSync(OUT, next);
  console.log(`redrew ${list.length} cities from their barangays: ${points(list)} points`);
  process.exit(0);
}

/**
 * Each Metro Manila city's outline, traced around its barangays: they are
 * painted on one grid (about 22 m a cell), the hairline gaps between them
 * closed, and the edge of each city followed and simplified.
 */
function citiesFromBarangays() {
  const CELL = 2e-4;
  const files = fs.readdirSync(AREAS).filter((f) => f.startsWith("138"));
  const areas = files.map((f) => JSON.parse(fs.readFileSync(path.join(AREAS, f), "utf8")));
  let [w, e, s, n] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const a of areas)
    for (const p of a.places)
      for (const r of p.rings)
        for (let i = 0; i < r.length; i += 2) {
          w = Math.min(w, r[i] / a.scale);
          e = Math.max(e, r[i] / a.scale);
          s = Math.min(s, r[i + 1] / a.scale);
          n = Math.max(n, r[i + 1] / a.scale);
        }
  const cols = Math.ceil((e - w) / CELL) + 4;
  const rows = Math.ceil((n - s) / CELL) + 4;
  const [ox, oy] = [w - 2 * CELL, s - 2 * CELL];
  const grid = new Uint8Array(cols * rows);
  areas.forEach((a, k) => {
    for (const p of a.places)
      for (let row = 0; row < rows; row++) {
        const y = (oy + (row + 0.5) * CELL) * a.scale;
        const xs = [];
        for (const r of p.rings)
          for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y) xs.push(((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]);
        xs.sort((p1, p2) => p1 - p2);
        for (let i = 0; i + 1 < xs.length; i += 2) for (let col = Math.ceil((xs[i] / a.scale - ox) / CELL - 0.5); (ox + (col + 0.5) * CELL) * a.scale <= xs[i + 1]; col++) grid[row * cols + col] = k + 1;
      }
  });
  // gaps a cell or two wide between neighbours belong to whoever surrounds them most
  for (let pass = 0; pass < 2; pass++) {
    const was = grid.slice();
    for (let row = 1; row < rows - 1; row++)
      for (let col = 1; col < cols - 1; col++) {
        const i = row * cols + col;
        if (was[i]) continue;
        const around = [i - 1, i + 1, i - cols, i + cols, i - cols - 1, i - cols + 1, i + cols - 1, i + cols + 1].map((j) => was[j]).filter(Boolean);
        if (around.length < 5) continue;
        grid[i] = around.sort((p1, p2) => around.filter((v) => v === p2).length - around.filter((v) => v === p1).length)[0];
      }
  }
  return areas
    .map((a, k) => ({ code: a.of, rings: trace(grid, cols, rows, k + 1).map((ring) => flat(simplify(ring.map(([x, y]) => [ox + x * CELL, oy + y * CELL]), CELL * 1.5), 1e4)).filter((r) => r.length >= 8) }))
    .sort((p1, p2) => p1.code.localeCompare(p2.code));
}

/** The closed edges of every patch of `id` on a grid, as rings of grid corners, inside kept on the left. */
function trace(grid, cols, rows, id) {
  const at = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && grid[y * cols + x] === id;
  const next = new Map();
  const add = (x1, y1, x2, y2) => next.set(`${x1},${y1}`, [...(next.get(`${x1},${y1}`) ?? []), [x2, y2]]);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) add(x, y, x + 1, y);
      if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) add(x, y + 1, x, y);
    }
  const rings = [];
  for (const [key, outs] of next)
    while (outs.length > 0) {
      const ring = [key.split(",").map(Number)];
      let here = outs.pop();
      while (`${here[0]},${here[1]}` !== key) {
        ring.push(here);
        here = next.get(`${here[0]},${here[1]}`).pop();
      }
      ring.push(ring[0]);
      // specks of a few cells are the grid's, not the city's
      if (Math.abs(area(ring)) >= 30) rings.push(ring);
    }
  return rings;
}

function flat(ring, scale) {
  const out = [];
  let last = "";
  for (const [lon, lat] of ring) {
    const key = `${Math.round(lon * scale)},${Math.round(lat * scale)}`;
    if (key !== last) out.push(...key.split(",").map(Number));
    last = key;
  }
  return out;
}

const read = (file) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
const manifest = read("manifest.json");

/** Ramer–Douglas–Peucker on one ring of [lon, lat] points. */
function simplify(ring, tolerance) {
  if (tolerance <= 0 || ring.length < 5) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = ring[a];
    const [bx, by] = ring[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    let worst = -1;
    let far = 0;
    for (let i = a + 1; i < b; i++) {
      // a closed ring starts and ends on the same point: measure from it
      const d = len < 1e-12 ? Math.hypot(ring[i][0] - ax, ring[i][1] - ay) : Math.abs(dy * ring[i][0] - dx * ring[i][1] + bx * ay - by * ax) / len;
      if (d > far) {
        far = d;
        worst = i;
      }
    }
    if (worst >= 0 && far > tolerance) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return ring.filter((_, i) => keep[i]);
}

/** Signed area of a ring, in square degrees. */
function area(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  return sum / 2;
}

/** A feature's polygons as flat integer rings: [lon, lat, lon, lat, …] × scale. */
function encode(geometry, scale, tolerance, minArea = 0) {
  const polygons = geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates];
  const rings = [];
  for (const polygon of polygons) {
    for (const ring of polygon) {
      if (minArea > 0 && Math.abs(area(ring)) < minArea) continue;
      const simple = simplify(ring, tolerance);
      const flat = [];
      let last = "";
      for (const [lon, lat] of simple) {
        const x = Math.round(lon * scale);
        const y = Math.round(lat * scale);
        if (`${x},${y}` === last) continue;
        last = `${x},${y}`;
        flat.push(x, y);
      }
      if (flat.length >= 8) rings.push(flat);
    }
  }
  return rings;
}

const cityCodes = ["1303900000", "1307400000", "1307500000", "1307600000"]
  .flatMap((district) => read(`geojson/provdists/medres/municities-provdist-${district}.0.01.json`).features)
  .map((feature) => String(feature.properties.adm3_psgc).padStart(10, "0"))
  .sort();

const regions = read("geojson/country/lowres/country.0.001.json").features.map((feature) => ({
  code: String(feature.properties.adm1_psgc).padStart(10, "0"),
  // islands under ~60 km² are left out: a position there is still "in the Philippines" by its bounds
  rings: encode(feature.geometry, 1e3, 0.02, 0.005),
}));
regions.sort((a, b) => a.code.localeCompare(b.code));

/*
 * The finer levels, one file per parent, loaded only once a position (or a
 * choice) has narrowed things down to that parent: a region's provinces, a
 * province's cities and municipalities, a Metro Manila city's barangays.
 * Each file carries the PSGC names and codes of its places with their
 * outlines, so naming a place never needs anyone else's server.
 *
 * src/skills/sos/places/areas/<parent PSGC>.json:
 *   { of, level, scale, psgc, places: [{ code, name, level, rings }] }
 */
fs.rmSync(AREAS, { recursive: true, force: true });
fs.mkdirSync(AREAS, { recursive: true });
const code10 = (n) => String(n).padStart(10, "0");
const NCR = "1300000000";
// "City of Cebu" is said "Cebu City"; NCR's own cities are named in places.ts
const cityName = (name) => name.replace(/^City of (.+)$/, "$1 City");
let areaFiles = 0;
let areaBytes = 0;
function writeArea(of, level, scale, places) {
  places.sort((a, b) => a.code.localeCompare(b.code));
  const text = JSON.stringify({ of, level, scale, psgc: manifest.psgc, places });
  fs.writeFileSync(path.join(AREAS, `${of}.json`), `${text}\n`);
  areaFiles++;
  areaBytes += text.length;
}

// regions → provinces (NCR's "districts" aren't provinces, and its cities are in shapes.ts already)
for (const file of fs.readdirSync(path.join(dir, "geojson/regions/lowres"))) {
  const { features } = read(`geojson/regions/lowres/${file}`);
  const region = code10(features[0].properties.adm1_psgc);
  if (region === NCR) continue;
  writeArea(
    region,
    "province",
    1e3,
    features.map((f) => ({ code: code10(f.properties.adm2_psgc), name: f.properties.adm2_en, level: "province", rings: encode(f.geometry, 1e3, 0.004, 0.0005) })),
  );
}

// provinces → cities and municipalities
for (const file of fs.readdirSync(path.join(dir, "geojson/provdists/lowres"))) {
  const { features } = read(`geojson/provdists/lowres/${file}`);
  if (features.length === 0 || code10(features[0].properties.adm1_psgc) === NCR) continue;
  writeArea(
    code10(features[0].properties.adm2_psgc),
    "city",
    1e4,
    features.map((f) => ({
      code: code10(f.properties.adm3_psgc),
      name: f.properties.geo_level === "City" ? cityName(f.properties.adm3_en) : f.properties.adm3_en,
      level: f.properties.geo_level === "City" ? "city" : "municipality",
      rings: encode(f.geometry, 1e4, 0.0015, 0.000005),
    })),
  );
}

// Metro Manila's cities → barangays (Manila's sub-municipalities overlap its barangays, so only barangays)
for (const code of cityCodes) {
  const file = fs.readdirSync(path.join(dir, "geojson/municities/medres")).find((f) => f.startsWith(`bgysubmuns-municity-${Number(code)}.`));
  if (!file) throw new Error(`no barangays for ${code}`);
  const { features } = read(`geojson/municities/medres/${file}`);
  writeArea(
    code,
    "barangay",
    1e5,
    features
      .filter((f) => f.properties.geo_level === "Bgy")
      .map((f) => ({ code: code10(f.properties.adm4_psgc), name: f.properties.adm4_en, level: "barangay", rings: encode(f.geometry, 1e5, 0.00006) })),
  );
}
console.log(`wrote ${areaFiles} area files to ${path.relative(ROOT, AREAS)}: ${(areaBytes / 1024).toFixed(0)} KB in all, loaded one at a time`);

// last, because the cities are drawn from the barangays just written
function points(list) {
  return list.reduce((sum, item) => sum + item.rings.reduce((s, r) => s + r.length / 2, 0), 0);
}
const cities = citiesFromBarangays();
const body = `// Generated by scripts/sos-shapes.mjs from faeldon/philippines-json-maps ${manifest.version} (PSGC ${manifest.psgc}).
// Boundaries: OCHA COD-AB by NAMRIA and PSA, CC BY-IGO. Do not edit by hand.

export const SHAPES_SOURCE = { psgc: ${JSON.stringify(manifest.psgc)}, version: ${JSON.stringify(manifest.version)} };

/** Rings as flat [lon, lat, …] integers: cities × 1e4 (about 11 m), regions × 1e3. */
export interface Shape {
  code: string;
  rings: number[][];
}

/** Metro Manila's 16 cities and 1 municipality, drawn from their barangays (${points(cities)} points). */
export const CITY_SHAPES: Shape[] = ${JSON.stringify(cities)};

/** The country's regions, coarse (${points(regions)} points): enough to say which region, never which street. */
export const REGION_SHAPES: Shape[] = ${JSON.stringify(regions)};
`;
fs.writeFileSync(OUT, body);
console.log(`wrote ${path.relative(ROOT, OUT)}: ${cities.length} cities (${points(cities)} pts), ${regions.length} regions (${points(regions)} pts), ${(body.length / 1024).toFixed(1)} KB`);
