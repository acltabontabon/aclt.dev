import { LAND_H, LAND_RUNS, LAND_STEP, LAND_W } from "./land";

/** The land mask, decoded once: 1 for land, 0 for water, LAND_W × LAND_H cells from 90°N, 180°W. */
export function decodeLand(): Uint8Array {
  const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  const mask = new Uint8Array(LAND_W * LAND_H);
  let row = 0;
  let col = 0;
  let value = 0;
  let n = 0;
  let shift = 0;
  for (let i = 0; i < LAND_RUNS.length && row < LAND_H; i++) {
    const ch = LAND_RUNS[i];
    if (ch === ".") {
      row++;
      col = 0;
      value = 0;
      continue;
    }
    const d = ALPHABET.indexOf(ch);
    if (d >= 32) {
      n |= (d - 32) << shift;
      shift += 5;
      continue;
    }
    n |= d << shift;
    if (value) mask.fill(1, row * LAND_W + col, row * LAND_W + col + n);
    col += n;
    value ^= 1;
    n = 0;
    shift = 0;
  }
  return mask;
}

const cell = (lat: number, lon: number) => {
  const r = Math.min(LAND_H - 1, Math.max(0, Math.floor((90 - lat) / LAND_STEP)));
  const c = ((Math.floor((lon + 180) / LAND_STEP) % LAND_W) + LAND_W) % LAND_W;
  return r * LAND_W + c;
};

export function isLand(mask: Uint8Array, lat: number, lon: number): boolean {
  return mask[cell(lat, lon)] === 1;
}

/** How much of a box (centre, half-sizes in degrees) is land, 0–1, from the cells it covers. */
export function landIn(mask: Uint8Array, lat: number, lon: number, halfLat: number, halfLon: number): number {
  const steps = Math.max(1, Math.ceil((2 * Math.max(halfLat, halfLon)) / LAND_STEP));
  let land = 0;
  let total = 0;
  for (let i = 0; i < steps; i++) {
    const la = lat - halfLat + ((i + 0.5) / steps) * 2 * halfLat;
    for (let j = 0; j < steps; j++) {
      const lo = lon - halfLon + ((j + 0.5) / steps) * 2 * halfLon;
      land += mask[cell(la, lo)];
      total++;
    }
  }
  return land / total;
}
