// Image → luminance grid, for character artwork drawn from a picture (the
// /about portrait, scripts/portrait.mjs): one 0–255 value per text cell.
//
// Build-time only: sharp never reaches the client bundle.
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// A monospace cell is roughly twice as tall as it is wide. The art is set at
// 0.6em advance × 1.2em line-height, so a square image needs half as many
// rows as columns.
export const CELL_ASPECT = 0.5;

/** Resolves a site-absolute path ("/images/…") to its file under public/. */
export function publicFile(src) {
  return path.join(ROOT, "public", src.replace(/^\//, ""));
}

/**
 * @param {string} file absolute path of the image
 * @param {{ cols: number, crop?: { left: number, top: number, width: number, height: number }, gamma?: number, clahe?: number }} options
 *   clahe: local contrast, as a window size in source pixels (before the grid is sampled)
 * @returns {Promise<{ cols: number, rows: number, cells: Uint8Array }>} luminance 0–255 per cell
 */
export async function luminance(file, { cols, crop, gamma = 1, clahe }) {
  let image = sharp(file);
  const meta = await image.metadata();
  const width = crop?.width ?? meta.width;
  const height = crop?.height ?? meta.height;
  if (crop) image = image.extract(crop);
  const rows = Math.max(1, Math.round(cols * CELL_ASPECT * (height / width)));
  let grey = image.flatten({ background: "#000000" }).greyscale();
  if (clahe) {
    // sharp applies the pipeline in a fixed order; materialise first so the
    // contrast works on the full-resolution photo, not on the tiny grid
    const full = await grey.png().toBuffer();
    grey = sharp(await sharp(full).clahe({ width: clahe, height: clahe, maxSlope: 3 }).png().toBuffer());
  }
  const { data } = await grey
    .resize(cols, rows, { fit: "fill", kernel: "lanczos3" })
    .normalise()
    .gamma(gamma === 1 ? undefined : gamma)
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { cols, rows, cells: new Uint8Array(data.buffer, data.byteOffset, cols * rows) };
}
