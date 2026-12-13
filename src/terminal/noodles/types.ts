/** Shapes shared by the noodle shop's data files. No logic here. */

export type Speaker = "chef" | "cat" | "passer" | "you";

/** One beat of an exchange: who, and what they said. */
export type Beat = readonly [Speaker, string];

/** One thing said: a remark from the chef, or a short exchange (two or three beats). */
export type Line = string | readonly Beat[];

export type DishId = "classic" | "instant" | "aldente" | "debt" | "incident" | "eventual" | "forbidden";

export type Sky = "rain" | "clear" | "storm" | "dawn";

/** Small things that happen on their own, now and then. */
export type EventId =
  | "star" // a shooting star
  | "boat" // a paper boat in a puddle
  | "duck" // a rubber duck beside the bowl
  | "thief" // the cat steals a noodle
  | "doze" // the chef nods off standing up, then wakes
  | "giant" // the chef serves an absurdly large bowl
  | "oneNoodle" // a customer orders a single noodle
  | "directions" // someone asks the way to production
  | "distributed" // an order for a distributed ramen architecture
  | "review" // the "architecture review rejected" sign goes up
  | "peek" // a passer-by stops to look into the shop
  | "cart" // a miniature noodle cart rolls past
  | "catStool"; // the cat takes the visitor's stool

export interface Lines {
  /** The very first time someone walks in. */
  arrive: Line[];
  /** Walking in again on a later visit. */
  returning: Line[];
  /** Walking in between midnight and five. */
  late: Line[];
  /** Said unprompted, now and then, between long silences. */
  musings: {
    engineer: Line[];
    corporate: Line[];
    architecture: Line[];
    unhinged: Line[];
    quiet: Line[];
    warm: Line[];
    everyday: Line[];
  };
  /** The visitor has done nothing at all for a long while. */
  still: Line[];
  /** The visitor keeps poking the same thing. */
  fidget: Line[];
  /** The menu was opened. */
  menu: Line[];
  /** A bowl of this is set down. */
  serve: Record<DishId, Line[]>;
  eat: Line[];
  /** The bowl is finished. */
  emptied: Line[];
  refill: Line[];
  cat: Line[];
  bell: Line[];
  lantern: Line[];
  /** The weather changed to this. */
  sky: Record<Sky, Line[]>;
  events: Record<EventId, Line[]>;
  /** The lights went out. Calm, not alarming. */
  outage: Line[];
  /** Forbidden Broth is happening to the shop. */
  forbidden: Line[];
  /** Handwritten notes left on the counter. */
  notes: string[];
  /** Left in the terminal transcript after the visitor goes. */
  leave: string[];
}
