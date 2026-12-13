/**
 * A small outdoor scene, one frame per tick: grass swaying, clouds drifting,
 * a tree, a bird now and then, optional rain. Pure, so frame 0 is the same on
 * the server and in the browser.
 */

export const WIDTH = 36;
export const HEIGHT = 12;

export type Tone = "sky" | "cloud" | "bird" | "leaf" | "trunk" | "grass" | "ground" | "rain";

/** A row as runs of same-coloured text. */
export type Row = { text: string; tone: Tone }[];

const CLOUD = ["   .--.     ", " .(    )--. ", "(__________)"];
const SMALL_CLOUD = [" .-. ", "(___)"];
const TREE = ["   .--.   ", " .(    ). ", "(   ..   )", " '-.||.-' ", "    ||    ", "    ||    "];
const TREE_X = 25;
const TREE_Y = 3;
const GRASS_Y = 9;
const BIRD_EVERY = 96;

function noise(n: number): number {
  let h = (n + 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function sway(tick: number, col: number, row: number): string {
  const phase = Math.sin(tick * 0.55 + col * 0.37 + row * 0.9) + Math.sin(tick * 0.13 + col * 0.05) * 0.6;
  return phase > 0.55 ? "/" : phase < -0.55 ? "\\" : "|";
}

export function frame(tick: number, rain: boolean): Row[] {
  const chars: string[][] = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(" "));
  const tones: Tone[][] = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill("sky"));
  const put = (x: number, y: number, ch: string, tone: Tone) => {
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT || ch === " ") return;
    chars[y][x] = ch;
    tones[y][x] = tone;
  };
  const draw = (art: string[], x: number, y: number, tone: (ch: string, row: number) => Tone) =>
    art.forEach((line, r) => [...line].forEach((ch, c) => put(x + c, y + r, ch, tone(ch, r))));

  // clouds drift right, slowly, and wrap
  const span = WIDTH + CLOUD[0].length;
  draw(CLOUD, (Math.floor(tick / 5) + 14) % span - CLOUD[0].length, 0, () => "cloud");
  draw(SMALL_CLOUD, (Math.floor(tick / 8) + 32) % (WIDTH + 5) - 5, 1, () => "cloud");

  // a bird crosses now and then, right to left, behind the tree
  const flight = tick % BIRD_EVERY;
  if (flight < WIDTH + 2) {
    const x = WIDTH - flight;
    const y = 2 + (Math.floor(flight / 6) % 2);
    put(x, y, tick % 2 === 0 ? "v" : "~", "bird");
  }

  // the tree; its leaves move a little
  const tree = TREE.map((line, r) => (r === 2 && Math.floor(tick / 6) % 2 === 1 ? line.replace("..", ".'") : line));
  draw(tree, TREE_X, TREE_Y, (ch, r) => (r >= 3 && ch === "|" ? "trunk" : "leaf"));

  // grass: a sparse row of tall blades, a dense row, then the ground
  for (let c = 0; c < WIDTH; c++) {
    if (noise(c) % 2 === 0 && !(c >= TREE_X + 4 && c <= TREE_X + 5)) put(c, GRASS_Y, sway(tick, c, 0), "grass");
    put(c, GRASS_Y + 1, noise(c + 101) % 5 === 0 ? "," : sway(tick, c, 1), "grass");
    put(c, GRASS_Y + 2, noise(c + 211) % 4 === 0 ? "." : "_", "ground");
  }

  if (rain) {
    for (let c = 0; c < WIDTH; c++) {
      if (noise(c + 7) % 3 !== 0) continue;
      const y = (tick + (noise(c + 13) % GRASS_Y)) % GRASS_Y;
      if (chars[y][c] === " ") put(c, y, noise(c) % 2 === 0 ? "'" : ".", "rain");
    }
  }

  return chars.map((row, y) => {
    const runs: Row = [];
    row.forEach((ch, x) => {
      const tone = ch === " " ? "sky" : tones[y][x];
      const prev = runs[runs.length - 1];
      if (prev && prev.tone === tone) prev.text += ch;
      else runs.push({ text: ch, tone });
    });
    return runs;
  });
}

export function plain(rows: Row[]): string[] {
  return rows.map((runs) => runs.map((r) => r.text).join(""));
}
