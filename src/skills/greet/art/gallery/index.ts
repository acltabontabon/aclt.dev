import { CRAFT } from "./craft";
import { NATURE } from "./nature";
import { PARTY } from "./party";
import { PATTERN } from "./pattern";
import { SKY } from "./sky";
import { type GalleryId } from "./ids";
import type { Piece } from "./types";

export { GALLERY_IDS, type GalleryId } from "./ids";

/** Every gallery artwork, by id. */
export const GALLERY: Record<GalleryId, Piece> = { ...SKY, ...NATURE, ...PARTY, ...PATTERN, ...CRAFT };
