import type { Depth, EffortId, Topic } from "../types";

/**
 * Noodle effort: the site's reasoning-effort selector.
 *
 * `depth` is the only thing here with functional meaning: it decides how much
 * of the existing content a response shows. Everything else is copy. To add a
 * joke, add a string; nothing else needs to change.
 */
export interface Effort {
  id: EffortId;
  label: string;
  depth: Depth;
  hidden?: boolean;
  /** One is shown in the selector, chosen per session. */
  descriptions: string[];
  /** Steam frames above the bowl, cycled while cooking and in the selector. */
  steam: string[];
  bowl: string;
  /** Milliseconds between revealed lines. */
  step: number;
  /** How often a cooking line gets follow-on lines, 0–1. */
  tailChance: number;
  messages: Partial<Record<Topic, string[]>> & { general: string[] };
}

export const EFFORTS: Effort[] = [
  {
    id: "instant",
    label: "Instant",
    depth: 0,
    descriptions: [
      "Technically edible.",
      "Just add hot water.",
      "Three minutes of engineering experience.",
      "No architecture review was harmed.",
      "Stack Overflow energy.",
    ],
    steam: [" ~   ", "  ~  ", "   ~ "],
    bowl: "\\_/  ",
    step: 0,
    tailChance: 0,
    messages: {
      general: [
        "Adding hot water…",
        "Skipping the architecture meeting…",
        "Deploying directly to the plate…",
        "Reading the first paragraph and hoping for the best…",
        "Reasoning has been marked as optional…",
      ],
      projects: ["Listing the free stuff. No commentary…", "Shipping the README only…"],
      writing: ["Reading the titles…", "Skimming…"],
      personal: ["Summarising a person in three minutes…"],
      architecture: ["Drawing one box. No arrows…"],
    },
  },
  {
    id: "aldente",
    label: "Al dente",
    depth: 1,
    descriptions: [
      "The recommended amount of overthinking.",
      "Firm enough to survive code review.",
      "Perfectly questionable judgment.",
      "Production-ready, allegedly.",
    ],
    steam: ["~ ~  ", " ~ ~ ", "~ ~  ", " ~  ~"],
    bowl: "\\≋/  ",
    step: 26,
    tailChance: 0.18,
    messages: {
      general: [
        "Consulting the broth…",
        "Seasoning the response…",
        "Applying a reasonable amount of engineering…",
        "Looking for the simplest solution. Suspicious…",
        "Performing a completely unnecessary noodle review…",
      ],
      projects: ["Emptying the pockets…", "Indexing side quests…", "Checking which ones actually shipped…"],
      writing: ["Finding the notebook…", "Rereading old opinions…"],
      personal: ["Consulting the human…", "Checking the facts against the source…"],
      architecture: ["Asking what happens if this breaks…", "Checking how the pieces fit…"],
    },
  },
  {
    id: "slow",
    label: "Slow-cooked",
    depth: 2,
    descriptions: [
      "Architecture committee has entered the chat.",
      "This could have been a microservice.",
      "Simmered in years of technical debt.",
      "Includes diagrams nobody asked for.",
    ],
    steam: ["~ ~ ~", " ~ ~ ", "~ ~ ~", " ~ ~~"],
    bowl: "\\≋≋≋/",
    step: 38,
    tailChance: 0.45,
    messages: {
      general: [
        "Simmering architectural decisions…",
        "Discovering another edge case…",
        "Introducing an abstraction to solve the previous abstraction…",
        "Resisting the urge to introduce another abstraction…",
        "Consulting the distributed broth…",
        "Waiting for eventual consistency…",
        "Negotiating with the architecture review board…",
        "Turning a simple question into a system design interview…",
      ],
      projects: [
        "Tracing each side quest back to its original excuse…",
        "Reading the release notes nobody reads…",
        "Consulting the distributed broth…",
      ],
      writing: ["Rereading everything, including the footnotes…", "Cross-referencing old opinions with newer ones…"],
      personal: ["Assembling a person from primary sources…", "Waiting for eventual consistency…"],
      architecture: [
        "Simmering architectural decisions…",
        "Negotiating with the architecture review board…",
        "Drawing the diagram, then the diagram of the diagram…",
      ],
    },
  },
  {
    id: "spicy",
    label: "Extra spicy",
    depth: 3,
    descriptions: [
      "Corporate governance has left the kitchen.",
      "Reasoning beyond the recommended dosage.",
      "The architecture astronaut has been summoned.",
      "May contain unsolicited distributed systems lectures.",
      "No adult supervision.",
    ],
    steam: ["♨ ♨ ♨", " ♨ ♨ ", "♨  ♨♨", "♨♨ ♨ "],
    bowl: "\\≋≋≋/",
    step: 30,
    tailChance: 0.75,
    messages: {
      general: [
        "Violating the CAP theorem emotionally…",
        "Introducing Kafka to a problem that didn't have one…",
        "Accidentally provisioning another availability zone…",
        "Rewriting the noodle factory in Rust…",
        "Creating seven microservices to boil water…",
        "Scaling the broth horizontally…",
        "Challenging decisions made in 2017…",
        "Opening a rabbit hole inside another rabbit hole…",
        "Achieving exactly-once noodle consumption. Allegedly…",
        "The intrusive architectural thoughts are winning…",
      ],
      projects: [
        "Consulting the distributed broth…",
        "Auditing every side quest for scope creep…",
        "Opening a rabbit hole inside another rabbit hole…",
      ],
      writing: ["Challenging opinions held in 2021…", "Reading between lines that were never there…"],
      personal: ["Performing a root cause analysis on a person…", "Challenging decisions made in 2017…"],
    },
  },
  {
    id: "forbidden",
    label: "Forbidden Broth",
    depth: 3,
    hidden: true,
    descriptions: [
      "Not approved for production.",
      "The noodle singularity.",
      "Reasoning without adult supervision.",
      "The architecture diagram has become sentient.",
    ],
    steam: ["◉ ~ ◉", "~ ◉ ~", "◉ ◉ ~", "~ ~ ◉"],
    bowl: "\\≋◉≋/",
    step: 34,
    tailChance: 1,
    messages: {
      general: [
        "Kubernetes is now managing the kitchen…",
        "The noodles have formed a consensus protocol…",
        "Creating a distributed monolith with extra steps…",
        "Terraform has provisioned the Philippines…",
        "The architecture is experiencing a spiritual outage…",
        "Asking the noodles to reason about themselves…",
        "The system has achieved artificial general broth…",
        "Successfully failed over to another dimension…",
      ],
    },
  },
];

/** Follow-on lines under a cooking message. Each entry is told in order. */
export const TAILS: Record<EffortId, string[][]> = {
  instant: [],
  aldente: [
    ["Looking for the simplest solution.", "Found it. Suspicious."],
    ["Estimating: a few minutes.", "That remains an unreliable estimate."],
    ["Checking the facts against the source."],
  ],
  slow: [
    ["Drawing a diagram nobody asked for.", "Adding a legend to the diagram."],
    ["Checking whether this needs a queue.", "It does not. Noted for later."],
    ["Scheduling an architecture review.", "Quorum not reached. Proceeding."],
    ["Estimating: a few minutes.", "That remains an unreliable estimate."],
    ["Discovering another edge case.", "Filing it under the previous edge case."],
  ],
  spicy: [
    ["Resisting the urge to rewrite everything in Rust.", "Resistance unsuccessful."],
    ["Checking whether this needs a queue.", "It does not. Adding one anyway."],
    ["Looking for the simplest solution.", "Found it. Proceeding with the other one."],
    ["Asking what happens if this breaks.", "Everything. Everything happens."],
    ["Introducing a boundary.", "Introducing a boundary around the boundary."],
    ["Consulting the architecture review board.", "The board is also me."],
  ],
  forbidden: [
    ["The noodles are voting.", "The noodles have elected a leader.", "The leader is a noodle."],
    ["Looking at the broth.", "The broth is looking back."],
    ["You are reading the status line.", "The status line is aware of this."],
    ["Failing over to another dimension.", "Latency is excellent here."],
  ],
};

export const DEFAULT_EFFORT: EffortId = "aldente";

export function effortOf(id: EffortId): Effort {
  return EFFORTS.find((e) => e.id === id) ?? EFFORTS[1];
}

/** "slow-cooked", "extra spicy", "al dente", "spicy" → an effort id. */
export function parseEffort(text: string): EffortId | undefined {
  const key = text.toLowerCase().replace(/[^a-z]/g, "");
  if (!key) return undefined;
  const names: Record<EffortId, string[]> = {
    instant: ["instant", "low", "fast", "quick"],
    aldente: ["aldente", "dente", "default", "medium", "balanced", "normal"],
    slow: ["slow", "slowcooked", "cooked", "high"],
    spicy: ["spicy", "extraspicy", "extra", "max", "xhigh"],
    forbidden: ["forbidden", "forbiddenbroth", "broth"],
  };
  for (const id of Object.keys(names) as EffortId[]) {
    if (names[id].includes(key)) return id;
  }
  return EFFORTS.find((e) => e.id.startsWith(key))?.id;
}
