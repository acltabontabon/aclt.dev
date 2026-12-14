import type { ContrabandShot } from "@/content/contraband";

/** The two files a screenshot comes in (scripts/shots.mjs), for the browser to choose from. */
export function srcsetOf(shot: ContrabandShot): string {
  return `${shot.small} 720w, ${shot.src} ${shot.width}w`;
}

/** Starts fetching a picture before it's shown, so the preview changes without a gap. */
export function warm(shot: ContrabandShot | undefined, sizes: string) {
  if (!shot || typeof Image === "undefined") return;
  const img = new Image();
  img.sizes = sizes;
  img.srcset = srcsetOf(shot);
}
