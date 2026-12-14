import type { ModelId, Topic } from "../types";

/**
 * CrisGPT's personalities. These are presentation modes, not models: each one
 * changes ordering, length and the commentary in the margin, never the facts.
 *
 * Asides are always rendered apart from the content and labelled, so a joke
 * can't be mistaken for something the site is claiming.
 */
export interface Model {
  id: ModelId;
  label: string;
  tagline: string;
  hidden?: boolean;
  /** Added to the effort's depth. Uncaffeinated says less at every level. */
  depthShift: -1 | 0;
  /** Technical rows come first and show one effort level earlier. */
  techFirst?: boolean;
  /** Lowest depth at which this model comments at all. 9 = never. */
  asideFrom: number;
  /** The margin label in front of an aside. */
  asideLabel: string;
  asides: Partial<Record<Topic, string[]>> & { general: string[] };
}

export const MODELS: Model[] = [
  {
    id: "crisgpt",
    label: "CrisGPT",
    tagline: "Balanced, curious, and moderately functional.",
    depthShift: 0,
    asideFrom: 3,
    asideLabel: "seasoning",
    asides: {
      general: [
        "This answer was assembled by hand. The hand is tired.",
        "No tokens were harmed. Several noodles were.",
        "Confidence: al dente.",
      ],
      projects: [
        "Each of these began as \"this will only take a weekend.\"",
        "The backlog of unstarted side quests is not shown, for morale.",
        "Scope was managed. Scope escaped. Scope was managed again.",
      ],
      writing: [
        "Publishing cadence: eventually consistent.",
        "Some of these opinions have since been refactored.",
      ],
      personal: [
        "Biography generated without a single buzzword. Unusual.",
        "Further detail is available in person, over noodles.",
      ],
      architecture: [
        "Every one of these opinions was earned at an inconvenient hour.",
        "The correct answer is \"it depends.\" The rest is commentary.",
      ],
    },
  },
  {
    id: "architect",
    label: "CrisGPT-Architect",
    tagline: "Will probably introduce a boundary.",
    depthShift: 0,
    techFirst: true,
    asideFrom: 1,
    asideLabel: "adr",
    asides: {
      general: [
        "Decision recorded. Status: accepted, pending regret.",
        "A boundary has been introduced around this answer.",
        "Consider what happens if this breaks.",
      ],
      projects: [
        "Bounded contexts: one per side quest. Coupling: a single tired maintainer.",
        "Single point of failure identified. It is the author.",
        "Each project is independently deployable. None are independently staffed.",
      ],
      writing: [
        "These are architecture decision records for a life. Format: prose.",
        "No diagrams were attached. This has been flagged.",
      ],
      personal: [
        "Component diagram of the author: one box, many responsibilities.",
        "Interface is stable. Implementation varies with sleep.",
      ],
      architecture: [
        "Finally, a question in scope.",
        "The pieces fit. The question is for how long.",
      ],
    },
  },
  {
    id: "overthinking",
    label: "CrisGPT-Overthinking",
    tagline: "There is always another edge case.",
    depthShift: 0,
    asideFrom: 1,
    asideLabel: "edge case",
    asides: {
      general: [
        "This page was built earlier. Things may have changed since. Things usually do.",
        "What if you meant the other thing? Considered. Proceeding regardless.",
        "This answer is correct for the question asked, which may not be the question meant.",
      ],
      projects: [
        "Versions are read at build time. A release could have shipped a minute ago.",
        "\"Released\" means a release exists. It makes no claim about bugs.",
        "A tenth project may exist that is not ready to be looked at.",
      ],
      writing: [
        "The author may no longer agree with all of this. The dates are provided for that reason.",
        "Reading time assumes no rereading. That assumption rarely holds.",
      ],
      personal: [
        "A person is hard to serialise. Some fields were dropped.",
        "This is accurate as of the last time someone updated it.",
      ],
      architecture: [
        "Every statement here has a counterexample in production somewhere.",
        "What if it doesn't break? Has anyone planned for that?",
      ],
    },
  },
  {
    id: "uncaffeinated",
    label: "CrisGPT-Uncaffeinated",
    tagline: "Fewer words. Lower expectations.",
    depthShift: -1,
    asideFrom: 9,
    asideLabel: "",
    asides: { general: [] },
  },
  {
    id: "unhinged",
    label: "CrisGPT-Unhinged",
    tagline: "The intrusive architectural thoughts won.",
    depthShift: 0,
    asideFrom: 0,
    asideLabel: "intrusive thought",
    asides: {
      general: [
        "What if the whole site were an event stream. What if you are an event.",
        "This could all be one very large YAML file. It nearly was.",
        "Somewhere a load balancer is balancing nothing. Think about that.",
      ],
      projects: [
        "None of these is the main quest. There is no main quest.",
        "Every one of these could be rewritten in Rust. Some already were. It begins.",
        "The contraband is a monorepo of the mind.",
      ],
      writing: [
        "Each post is a commit message for a feeling.",
        "The notebook has no tests. It has never needed them. Allegedly.",
      ],
      personal: [
        "The man is a distributed system. Consensus is reached over dinner.",
        "Powered by noodles. The noodles have not been consulted about this.",
      ],
      architecture: [
        "Draw one more box. Just one. It will fix everything.",
        "The pieces fit because they are afraid not to.",
      ],
    },
  },
  {
    id: "2am",
    label: "CrisGPT-2AM",
    tagline: "Too tired to code. Too stubborn to stop.",
    hidden: true,
    depthShift: 0,
    asideFrom: 0,
    asideLabel: "02:00",
    asides: {
      general: [
        "It's that magical hour.",
        "And yep, it's still 2 AM.",
        "Is this even worth it? Yes. Keep going.",
      ],
      projects: [
        "Working on something no one asked for, and definitely no one's paying for.",
        "Never walking away empty-handed. Learning counts.",
      ],
      writing: ["Written at hours like this one, mostly."],
      personal: ["Still here. Still stubborn."],
    },
  },
];

export const DEFAULT_MODEL: ModelId = "crisgpt";

export function modelOf(id: ModelId): Model {
  return MODELS.find((m) => m.id === id) ?? MODELS[0];
}

export function parseModel(text: string): ModelId | undefined {
  const key = text.toLowerCase().replace(/^crisgpt[-\s]?/, "").replace(/[^a-z0-9]/g, "");
  if (!key) return text.trim() ? "crisgpt" : undefined;
  if (key === "default" || key === "balanced") return "crisgpt";
  return MODELS.find((m) => m.id === key || m.id.startsWith(key))?.id;
}
