/**
 * A small signature for each project, drawn with ASCII and the box-drawing
 * block the font carries. Purely decorative: a project without one is fine.
 */
export const MARKS: Record<string, string[]> = {
  "draft-canvas": ["┌──┐   ┌──┐", "│  ├──>│  │", "└──┘   └──┘"],
  habi: ["╲╱╲╱╲╱╲╱", "╱╲╱╲╱╲╱╲", "╲╱╲╱╲╱╲╱"],
  scuttle: ["(\\/)  (\\/)", "  \\(..)/  ", "  ^^  ^^  "],
  vortex: ["      ▂▅█▅  ", "  ▁▂▃▅████▃▁", "────────────"],
  muni: [" .-~~~-.  ", "(  . .  ) ", " `-~~~-'o."],
  katha: [" ___ ___ ", "/ i | ii\\", "\\___|___/"],
  launchpad: ["   /\\   ", "  |==|  ", " _/||\\_ "],
  isalin: ['"hello"   ', "   ↓      ", '"kumusta" '],
  "openwealth-spring-boot-starter": ["<starter>", "  $ $ $  ", "</starter>"],
};

/** Luminance digit → glyph, for screenshots shown as characters. */
export const SHOT_RAMP = " .:-=+*#%@";

export function shotText(grid: readonly string[]): string {
  return grid.map((row) => [...row].map((c) => SHOT_RAMP[Number(c)] ?? " ").join("")).join("\n");
}
