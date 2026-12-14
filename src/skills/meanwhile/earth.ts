import { bayer, BIT, Cells, ign, INK, resolveInks, type Grid } from "./ink";
import { decodeLand, landIn } from "./land-mask";
import { subsolar } from "./sun";

/**
 * The Earth in braille stipple, lit by the sun at one instant. Land is every
 * dot; the sea is an orderly halftone whose density is the light falling on
 * it. The colour of each cell is how high the sun stands there: sand while
 * it is up, terracotta when it is low, through dusk into a cool slate. The
 * twilight bands are the real civil and nautical twilight, not a gradient
 * painted at the clock's say-so.
 *
 * Equirectangular, centred on the first place's longitude, cropped to the
 * latitudes people mostly live at. A frame is a function of the instant and
 * the centre; it is drawn only when one of them, the size or the theme
 * changes.
 */

const NORTH = 78;
const SOUTH = -58;
const SPAN = NORTH - SOUTH;
const RAD = Math.PI / 180;

export interface EarthInput {
  instant: number;
  /** The longitude in the middle of the map. */
  lon0: number;
}

/** Where a point is on the map, as fractions of its width and height. */
export function project(lat: number, lon: number, lon0: number): { x: number; y: number } {
  const x = ((((lon - lon0 + 180) % 360) + 360) % 360) / 360;
  return { x, y: (NORTH - lat) / SPAN };
}

/** The point under a fraction of the map. */
export function unproject(x: number, y: number, lon0: number): { lat: number; lon: number } {
  const lon = ((((lon0 - 180 + x * 360 + 180) % 360) + 360) % 360) - 180;
  return { lat: NORTH - y * SPAN, lon };
}

const SEA = 0;
const GRID = 1;
const LAND = 2;
const SUN = 3;

// thresholds, as sines of the sun's elevation
const S6 = Math.sin(6 * RAD);
const S0 = Math.sin(-0.833 * RAD);
const SM6 = Math.sin(-6 * RAD);
const SM12 = Math.sin(-12 * RAD);
const SM18 = Math.sin(-18 * RAD);

let LAND_MASK: Uint8Array | null = null;

export class Earth {
  private cells: Cells;
  private input: EarthInput | null = null;
  private grid: Grid | null = null;
  private inks: string[] = [];
  private frame = 0;
  private cleanups: (() => void)[] = [];
  // per dot, for the current size and centre
  private X = 0;
  private Y = 0;
  private land = new Uint8Array(0);
  private edge = new Float32Array(0);
  private lonOf = new Float32Array(0);
  private latOf = new Float32Array(0);
  private gridDot = new Uint8Array(0);
  private geoKey = "";

  private root: HTMLElement;

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    this.root = root;
    this.cells = new Cells(canvas, ctx, 4);
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(root);
    const theme = new MutationObserver(() => {
      this.inks = resolveInks(this.root);
      this.resize(true);
    });
    // the theme is the one thing that recolours the inks; `style` also changes with the on-screen keyboard (--keyboard), which must not rebuild the canvas
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this.cleanups.push(
      () => resize.disconnect(),
      () => theme.disconnect(),
    );
    this.inks = resolveInks(root);
    this.resize();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.cleanups.forEach((fn) => fn());
  }

  set(input: EarthInput) {
    const before = this.input;
    this.input = input;
    if (before && before.instant === input.instant && before.lon0 === input.lon0) return;
    this.schedule();
  }

  private schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  private resize(force = false) {
    const width = Math.floor(this.root.getBoundingClientRect().width);
    if (width < 40) return;
    const target = Math.max(4.5, Math.min(7, width / 150));
    const cols = Math.round(width / target);
    const cw = width / cols;
    const ch = cw * 2;
    const rows = Math.max(8, Math.round((width * SPAN) / 360 / ch));
    if (!force && this.grid && this.grid.cols === cols && Math.abs(this.grid.cw - cw) < 0.01) return;
    this.grid = { cols, rows, cw, ch };
    this.cells.size(this.grid, this.inks);
    this.geoKey = "";
    this.schedule();
  }

  /** Which dots are land, the edges' fade and the graticule: only when the size or the centre changes. */
  private geometry(lon0: number) {
    const g = this.grid!;
    const key = `${g.cols}x${g.rows}@${lon0}`;
    if (key === this.geoKey) return;
    this.geoKey = key;
    LAND_MASK ??= decodeLand();
    const X = (this.X = g.cols * 2);
    const Y = (this.Y = g.rows * 4);
    this.lonOf = new Float32Array(X);
    this.latOf = new Float32Array(Y);
    for (let x = 0; x < X; x++) this.lonOf[x] = lon0 - 180 + ((x + 0.5) / X) * 360;
    for (let y = 0; y < Y; y++) this.latOf[y] = NORTH - ((y + 0.5) / Y) * SPAN;
    const halfLon = 180 / X;
    const halfLat = SPAN / Y / 2;
    this.land = new Uint8Array(X * Y);
    this.edge = new Float32Array(X * Y);
    this.gridDot = new Uint8Array(X * Y);
    const fadeX = Math.max(3, X * 0.035);
    const fadeY = Math.max(2, Y * 0.07);
    const lineEvery = X > 260 ? 3 : 2;
    const tropic = (lat: number) => Math.abs(lat - 23.44) <= halfLat || Math.abs(lat + 23.44) <= halfLat;
    for (let y = 0; y < Y; y++) {
      const lat = this.latOf[y];
      const ey = Math.min(1, (y + 0.5) / fadeY, (Y - y - 0.5) / fadeY);
      for (let x = 0; x < X; x++) {
        const i = y * X + x;
        const cover = landIn(LAND_MASK, lat, this.lonOf[x], halfLat, halfLon);
        // coasts dissolve into stipple rather than stepping
        this.land[i] = cover > 0.12 + 0.6 * ign(x, y) ? 1 : 0;
        const ex = Math.min(1, (x + 0.5) / fadeX, (X - x - 0.5) / fadeX);
        const e = Math.min(ex, ey);
        this.edge[i] = e * e * (3 - 2 * e);
        if (this.land[i]) continue;
        const lon = ((((this.lonOf[x] + 180) % 360) + 360) % 360) - 180;
        if (Math.abs(lat) <= halfLat && x % lineEvery === 0) this.gridDot[i] = 2;
        else if (tropic(lat) && x % (lineEvery * 2) === 0) this.gridDot[i] = 1;
        else if (Math.abs(Math.abs(lon) - 180) <= halfLon && y % lineEvery === 0) this.gridDot[i] = 1;
      }
    }
  }

  private draw() {
    const input = this.input;
    const g = this.grid;
    if (!input || !g || !this.cells.atlas) return;
    this.geometry(input.lon0);
    const { X, Y } = this;
    const sun = subsolar(input.instant);
    const sinD = Math.sin(sun.lat * RAD);
    const cosD = Math.cos(sun.lat * RAD);
    const cosH = new Float32Array(X);
    for (let x = 0; x < X; x++) cosH[x] = Math.cos((this.lonOf[x] - sun.lon) * RAD);
    const A = new Float32Array(Y);
    const B = new Float32Array(Y);
    for (let y = 0; y < Y; y++) {
      A[y] = Math.sin(this.latOf[y] * RAD) * sinD;
      B[y] = Math.cos(this.latOf[y] * RAD) * cosD;
    }

    const cells = this.cells;
    cells.clear();
    const seaBits = cells.bits[SEA];
    const seaInk = cells.ink[SEA];
    const seaA = cells.alpha[SEA];
    const gridBits = cells.bits[GRID];
    const gridInk = cells.ink[GRID];
    const gridA = cells.alpha[GRID];
    const landBits = cells.bits[LAND];
    const landInk = cells.ink[LAND];
    const landA = cells.alpha[LAND];

    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const ci = r * g.cols + c;
        let landSum = 0;
        let landN = 0;
        let landEdge = 0;
        let seaSum = 0;
        let seaN = 0;
        let seaEdge = 0;
        let gridN = 0;
        let gridW = 0;
        for (let dy = 0; dy < 4; dy++) {
          const y = r * 4 + dy;
          for (let dx = 0; dx < 2; dx++) {
            const x = c * 2 + dx;
            const i = y * X + x;
            const s = A[y] + B[y] * cosH[x];
            if (this.land[i]) {
              // land is a halftone too: solid in sunlight, thinning through twilight to a light stipple at night
              const fill = s >= S0 ? 1 : s >= SM6 ? 0.8 : s >= SM12 ? 0.6 : s >= SM18 ? 0.5 : 0.44;
              if (fill < 1 && bayer(x, y) >= fill) continue;
              landBits[ci] |= BIT[dx][dy];
              landSum += s;
              landN++;
              landEdge += this.edge[i];
              continue;
            }
            if (this.gridDot[i]) {
              gridBits[ci] |= BIT[dx][dy];
              gridN++;
              gridW += this.gridDot[i] * this.edge[i];
              continue;
            }
            // the sea's halftone: six dots in sixteen in full sun, one in sixteen at night
            const density = s >= S6 ? 0.375 : s >= S0 ? 0.3125 : s >= SM6 ? 0.1875 : s >= SM12 ? 0.125 : 0.0625;
            if (bayer(x, y) < density) {
              seaBits[ci] |= BIT[dx][dy];
              seaSum += s;
              seaN++;
              seaEdge += this.edge[i];
            }
          }
        }
        if (landN) {
          const s = landSum / landN;
          const e = landEdge / landN;
          if (s >= S6) {
            landInk[ci] = INK.day;
            landA[ci] = 0.92 * e;
          } else if (s >= S0) {
            landInk[ci] = INK.low;
            landA[ci] = 0.9 * e;
          } else if (s >= SM6) {
            landInk[ci] = INK.dusk;
            landA[ci] = 0.78 * e;
          } else {
            landInk[ci] = INK.night;
            landA[ci] = (s >= SM12 ? 0.7 : s >= SM18 ? 0.62 : 0.56) * e;
          }
        }
        if (seaN) {
          const s = seaSum / seaN;
          const e = seaEdge / seaN;
          seaInk[ci] = s >= S0 ? INK.day : s >= SM6 ? INK.low : INK.night;
          seaA[ci] = (s >= S0 ? 0.5 : s >= SM6 ? 0.4 : s >= SM12 ? 0.32 : 0.26) * e;
        }
        if (gridN) {
          gridInk[ci] = INK.faint;
          gridA[ci] = Math.min(0.55, 0.2 + 0.12 * (gridW / gridN));
        }
      }
    }

    // the sun itself, where it stands overhead: a small ring of brass
    const sx = (((((sun.lon - input.lon0 + 180) % 360) + 360) % 360) / 360) * X;
    const sy = ((NORTH - sun.lat) / SPAN) * Y;
    const ring = 2.7;
    for (let y = Math.floor(sy - 4); y <= Math.ceil(sy + 4); y++) {
      if (y < 0 || y >= Y) continue;
      for (let x = Math.floor(sx - 4); x <= Math.ceil(sx + 4); x++) {
        const xx = ((x % X) + X) % X;
        const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy);
        if (Math.abs(d - ring) > 0.55 && d > 0.75) continue;
        const ci = Math.floor(y / 4) * g.cols + Math.floor(xx / 2);
        cells.bits[SUN][ci] |= BIT[xx % 2][y % 4];
        cells.ink[SUN][ci] = INK.brass;
        cells.alpha[SUN][ci] = 1;
        // the ring sits on top of whatever was there
        landBits[ci] &= ~BIT[xx % 2][y % 4];
        seaBits[ci] &= ~BIT[xx % 2][y % 4];
        gridBits[ci] &= ~BIT[xx % 2][y % 4];
      }
    }

    cells.render(g);
  }
}
