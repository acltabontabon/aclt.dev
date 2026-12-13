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
  | "catStool" // the cat takes the visitor's stool
  | "hat" // the cat is wearing a tiny chef's hat; nobody knows where it came from
  | "egg" // the moon looks like an egg for a while
  | "lunch" // the chef takes a break and eats a bowl of his own noodles
  | "noMeetings"; // a sign goes up: meetings permanently discontinued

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

// ——— conversations ———

/** The people who come back. Each has a silhouette in Cast.tsx and a name in regulars.ts. */
export type RegularId =
  | "astronaut" // the Architecture Astronaut
  | "senior" // the exhausted senior engineer
  | "junior" // the overenthusiastic junior developer
  | "pm" // the product manager
  | "maximalist" // the AI maximalist
  | "consultant" // the consultant
  | "mystic" // the mysterious regular
  | "quiet" // the quiet regular
  | "nurse" // a night-shift nurse, nothing to do with software
  | "rider" // a delivery rider between orders
  | "tita"; // runs the sari-sari store two doors down

/** Who can say something. "stage" is a stage direction: shown in italics, with no name. */
export type Who = "chef" | "you" | "cat" | "stage" | RegularId;

/** A look on the chef's face (it applies to him whoever is speaking). */
export type Face =
  | "stare" // looks at you, perfectly still, for slightly too long
  | "brow" // one eyebrow up
  | "smile" // the smallest possible smile
  | "shrug"
  | "sigh"
  | "cat" // glances at the cat
  | "flat" // unimpressed, eyelids at half mast
  | "nod"
  | "think"; // looks up and away, considering it

/** Something that happens in the drawing when a node is reached. */
export type Effect =
  | "rack" // a tiny server rack appears beside the pot
  | "cloud" // a ridiculous cloud of steam billows out of the pot
  | "outage" // a hand-lettered TEMPORARY OUTAGE sign hangs from the beam
  | "catLeaves" // the cat gets up and walks off
  | "catHat" // the cat wears a tiny chef's hat for a while
  | "robot" // a small, earnest robot (the noodle agent) on the counter
  | "diagram" // an enormous architecture diagram unrolls down the counter
  | "sign" // MEETINGS PERMANENTLY DISCONTINUED goes up on the post
  | "eggMoon" // the moon looks suspiciously like an egg
  | "refill" // another bowl for the visitor
  | "chefBowl" // the chef sets down a bowl of his own
  | "glow" // the broth glows faintly violet
  | "duck" // the rubber duck turns up on the counter
  | "dashboard" // a little noodle-tracking dashboard on a stand
  | "rival"; // a rival noodle shop's lantern lights up across the street

export type Sound = "bell" | "clink" | "pour" | "purr" | "squeak" | "steps";

/** One thing said: who, the words (or a few interchangeable wordings), and optionally the chef's face. */
export type Said = readonly [Who, string | readonly string[]] | readonly [Who, string | readonly string[], Face];

/**
 * What kind of answer a choice is. Only used to keep the chef honest:
 * "decline" must be met without a follow-up question, "frustrated" and
 * "tired" must be acknowledged before anything clever (see talk.ts).
 */
export type Tone =
  | "open"
  | "frustrated"
  | "tired"
  | "unsure"
  | "ambitious"
  | "content"
  | "playful"
  | "absurd"
  | "disagree"
  | "agree"
  | "decline"
  | "redirect"
  | "more";

export interface Choice {
  /** The visitor's words, short enough for a button. */
  say: string;
  /** The node it leads to. */
  to: string;
  tone?: Tone;
  /** Remember this for the rest of the visit (never stored). */
  sets?: string;
}

export interface Node {
  say: readonly Said[];
  /** Said instead of `say` when the visit already holds this flag (a callback to something said earlier). */
  recall?: { if: string; say: readonly Said[] };
  /** Two to four answers. Without them (and without `next`) the conversation ends here. */
  ask?: readonly Choice[];
  /** Carry straight on to this node: customers talking among themselves. */
  next?: string;
  /** In a scene: where it goes when the visitor doesn't chime in. Required when a scene asks. */
  idle?: string;
  /** Happens in the drawing when this node is reached. */
  do?: Effect;
  sound?: Sound;
}

export type Theme =
  | "meetings"
  | "incidents"
  | "architecture"
  | "ai"
  | "leadership"
  | "career"
  | "side"
  | "life"
  | "philosophy"
  | "absurd"
  | "kitchen";

export interface Scenario {
  /** Unique, kebab-case. */
  id: string;
  /** chat: the chef and the visitor. scene: a regular at the counter. dilemma: a questionable kitchen decision. */
  kind: "chat" | "scene" | "dilemma";
  theme: Theme;
  /** For a scene: the regular who comes in and sits down. */
  guest?: RegularId;
  /** For a regular's small story across visits: 1, 2, 3… shown in order, one per visit at most. */
  chapter?: number;
  /** Only when the weather is one of these. */
  sky?: readonly Sky[];
  /** How often it comes up compared with the rest (default 1; rare ones 0.2–0.5). */
  weight?: number;
  /** The first node. */
  start: string;
  nodes: Readonly<Record<string, Node>>;
}

/** The small pools around conversations. */
export interface TalkPools {
  /** The chef asked something and got no answer: said at most once, then he goes back to work. */
  silence: Line[];
  /** Picking a paused conversation back up. */
  resume: Line[];
  /** The visitor chose to say nothing. Never a question. */
  decline: Line[];
  /** The visitor sits down to be quiet. Said once. */
  quietOn: Line[];
  /** The visitor comes back from sitting quietly. */
  quietOff: Line[];
  /** The visitor wants to talk; the chef has a question ready. Leads straight into a chat. */
  open: Line[];
  /** Pinned to the noticeboard. */
  notices: string[];
  /** Said about the cat when petted (on top of LINES.cat). */
  cat: Line[];
  /** The cat-safe treat jar. */
  treat: Line[];
  /** Found at the bottom of the soup, now and then. */
  soup: Line[];
  /** The rubber duck. */
  duck: Line[];
}
