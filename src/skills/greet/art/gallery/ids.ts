/**
 * The gallery's ids, in the order the design menu lists it. The order of GALLERY_IDS
 * is part of every link (see ARTS in payload.ts): append, never reorder.
 */
export const GALLERY_IDS = [
  "aurora", "rain", "comet", "eclipse", "dawn", "snowglobe", "clouds", "storm", "rainbow", "meteors",
  "sakura", "leaves", "fireflies", "vines", "bamboo", "koi", "butterflies", "dandelion", "surf", "ridges",
  "balloons", "bubbles", "streamers", "sparklers", "disco", "kites", "cranes", "bokeh", "vigil", "glitter",
  "spiral", "mandala", "moire", "kumiko", "honeycomb", "tartan", "pulse", "maze", "truchet", "radar",
  "typewriter", "halftone", "crossstitch", "neon", "chalk", "mosaic", "stainedglass", "papercut", "doily", "marble",
] as const;

export type GalleryId = (typeof GALLERY_IDS)[number];
