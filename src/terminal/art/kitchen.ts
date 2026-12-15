import type { EffortId } from "../types";

/**
 * What each noodle effort looks like in the selector: a few frames each, the
 * steam moving, a bigger pot as the effort goes up. ASCII
 * where it can be; anything else sits in its own cell (see Art).
 */
export const KITCHEN: Record<EffortId, string[][]> = {
  instant: [
    ["            ", "     ~      ", "    .-.     ", "   (___)    ", "            "],
    ["            ", "      ~     ", "    .-.     ", "   (___)    ", "            "],
  ],
  aldente: [
    ["     ) )    ", "    ( (     ", "  _______   ", "  \\~~~~~/   ", "   \\___/    "],
    ["    ( (     ", "     ) )    ", "  _______   ", "  \\~~~~~/   ", "   \\___/    "],
  ],
  slow: [
    ["  ( )  ( )  ", " _(_)__(_)_ ", "|==========|", "|  ~~~~~~  |", "|__________|"],
    ["   ( )  ( ) ", " _(_)__(_)_ ", "|==========|", "|  ~~~~~~  |", "|__________|"],
    ["  ( ) ( )   ", " _(_)__(_)_ ", "|==========|", "|  ~ ~~~ ~ |", "|__________|"],
  ],
};
