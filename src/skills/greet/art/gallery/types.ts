import type { SystemSpec } from "../draw";

/**
 * One artwork of the gallery: designs any occasion can wear, after its own.
 * Everything the workshop and the recipient's page need to know about it is
 * here, so adding one is adding an entry (and its id at the end of ARTS in
 * payload.ts, which links point at by position).
 */
export interface Piece {
  /** Its name in the design menu: one or two words, sentence case ("Paper cranes"). Unique across all designs. */
  name: string;
  /** What touching it does, said once, quietly, lower case ("tap to release a balloon"). */
  touch: string;
  /** Its own light: a near-black stage, a quiet ink, its two colours and a spark. All #rrggbb. */
  light: { bg: string; ink: string; a: string; b: string; c: string };
  /** How much of the art's height one line of the name may take, when not the usual 0.52. */
  nameScale?: number;
  spec: SystemSpec;
}
