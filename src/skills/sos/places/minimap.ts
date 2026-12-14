import type { Fix } from "./locate";
import type { Shape } from "./shapes";

/**
 * A small map of where a fix is, drawn from the city outlines bundled with
 * the page: no tiles, no map service, works offline. It frames the city the
 * fix is in (and the fix's accuracy circle, whole), so the point reads as
 * "here, in this city", and the circle is never drawn smaller than it is.
 * Pure and tested.
 */

export interface Minimap {
  width: number;
  height: number;
  /** Outline paths in view, the one the fix is in marked. */
  outlines: { code: string; d: string; home: boolean }[];
  /** The fix. */
  x: number;
  y: number;
  /** The accuracy circle's radius, in the same units. */
  r: number;
  /** Metres across the view: for the caption. */
  span: number;
}

const M_PER_DEG = 111_320;

export function minimap(fix: Fix, shapes: Shape[], home: string | undefined, width = 320, height = 180): Minimap {
  const accuracy = Number.isFinite(fix.accuracy) && fix.accuracy > 0 ? fix.accuracy : 50;
  const cos = Math.cos((fix.lat * Math.PI) / 180);
  // metres east and north of the fix
  const mx = (lon: number) => (lon - fix.lon) * cos * M_PER_DEG;
  const my = (lat: number) => (lat - fix.lat) * M_PER_DEG;

  // the frame: the home city's extent and the whole accuracy circle, at least 1.5 km
  let [x0, x1, y0, y1] = [-accuracy, accuracy, -accuracy, accuracy];
  const homeShape = shapes.find((s) => s.code === home);
  if (homeShape) {
    for (const ring of homeShape.rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = mx(ring[i] / 1e4);
        const y = my(ring[i + 1] / 1e4);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
  }
  const pad = 0.08;
  let w = Math.max(1500, (x1 - x0) * (1 + pad * 2));
  const h = Math.max(1500 * (height / width), (y1 - y0) * (1 + pad * 2));
  // keep the aspect of the box: widen it when it is the taller one (only the width sets the scale)
  if (w / h <= width / height) w = h * (width / height);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const k = width / w;
  const px = (x: number) => width / 2 + (x - cx) * k;
  const py = (y: number) => height / 2 - (y - cy) * k;

  const outlines: Minimap["outlines"] = [];
  for (const shape of shapes) {
    let near = false;
    const parts: string[] = [];
    for (const ring of shape.rings) {
      let d = "";
      for (let i = 0; i < ring.length; i += 2) {
        const x = px(mx(ring[i] / 1e4));
        const y = py(my(ring[i + 1] / 1e4));
        if (x > -width && x < width * 2 && y > -height && y < height * 2) near = true;
        d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      parts.push(`${d}Z`);
    }
    if (near) outlines.push({ code: shape.code, d: parts.join(""), home: shape.code === home });
  }
  // the home outline last, so it draws over its neighbours' shared edges
  outlines.sort((a, b) => Number(a.home) - Number(b.home));
  return { width, height, outlines, x: px(0), y: py(0), r: accuracy * k, span: w };
}
