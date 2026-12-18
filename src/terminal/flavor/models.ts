import type { Depth, ModelId, Topic } from "../types";

/**
 * CrisGPT's personalities. Presentation profiles, not models: each changes who
 * is talking (the voice, the jokes, the order things come in), never the
 * facts, a result or a number. How much is shown is the noodle effort's
 * business (efforts.ts); the two compose without knowing about each other.
 *
 * Asides are always rendered apart from the content and labelled, so a joke
 * can't be mistaken for something the site is claiming. Nothing here is used
 * by /sos, the money tools' figures or anything else that has to be exact.
 */

/** Parts of the visitor's day, for the status line under the welcome. */
export type Part = "night" | "early" | "work" | "lunch" | "weekend" | "evening" | "late";

export interface Model {
  id: ModelId;
  label: string;
  /** What it is, in one line: the menu's description. */
  tagline: string;
  /** How it sounds: quoted in the menu, so choosing it is no surprise. */
  sample: string;
  /** Technical rows come first and show one effort level earlier. */
  techFirst?: boolean;
  /** Lowest depth at which it comments in the margin, and how often it bothers (0–1). */
  asideFrom: Depth;
  asideRate: number;
  /** The margin label in front of an aside, and its mark (also shown in the picker). */
  asideLabel: string;
  mark: string;
  asides: Partial<Record<Topic, string[]>> & { general: string[] };
  /** The tools' own remarks (a break's verdict, a game's commentary) are its kind of thing. */
  commentary: boolean;
  /** The status line's second sentence, by part of the day. */
  moods: Record<Part, string[]>;
  /** The prompt, empty: on the welcome, narrow, in a session, and after a long silence. Each says / is there. */
  placeholder: { welcome: string; short: string; session: string; idle: string };
  /** The line a response "cooks" with. Never shown at Instant, which doesn't pretend to cook. */
  cooking: Partial<Record<Topic, string[]>> & { general: string[] };
  /** How a tool is announced: `{id}` is its name. */
  deploying: string;
  /** Small talk and honest failure. */
  greetings: string[];
  greetingNext: string;
  thanks: string[];
  fallback: string[];
  /** Before the commands that share a word with the question, or before safe ground. */
  fallbackNear: string;
  fallbackNone: string;
  /** Under "command not found" when nothing is close. */
  notFound: string;
  /** Before a few choices, when a question could mean more than one thing. */
  clarify: string;
  /** The welcome's one suggestion is introduced as… */
  suggests: string;
  /** The help page's group names, in its own words. */
  groups: { explore: string; coping: string; session: string };
  /** Said once, quietly, under the prompt after its name when it's chosen: short, so it never has to be cut off. */
  chosen: string;
}

export const MODELS: Model[] = [
  {
    id: "crisgpt",
    label: "CrisGPT",
    tagline: "Balanced, practical, dry. Start here.",
    sample: "Take the long lunch.",
    asideFrom: 2,
    asideRate: 0.4,
    asideLabel: "seasoning",
    mark: "※",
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
      personal: [
        "Biography generated without a single buzzword. Unusual.",
        "Further detail is available in person, over noodles.",
      ],
      architecture: [
        "Every one of these opinions was earned at an inconvenient hour.",
        "The correct answer is \"it depends.\" The rest is commentary.",
      ],
    },
    commentary: false,
    moods: {
      night: ["Sleep remains an option.", "Tomorrow's problem starts tonight.", "Questionable decisions welcome."],
      early: ["Consciousness is optional.", "Nobody should be awake right now.", "The coffee isn't working yet. Neither am I."],
      work: ["This counts as research.", "Your employer doesn't need to know.", "Productivity is loosely defined here."],
      lunch: ["Take the long lunch.", "Eating at your desk again, I see."],
      weekend: ["It's the weekend. Bold of you.", "Nobody's paying you for this. Same.", "Rest is also a feature."],
      evening: ["Officially after hours.", "Expectations managed.", "No business model detected."],
      late: ["Unfortunately operational.", "Right on time.", "Questionable decisions welcome."],
    },
    placeholder: {
      welcome: "What are we cooking today? Ask, or type /",
      short: "Ask, or type /",
      session: "Ask something, or type / for commands",
      idle: "No thoughts. Just broth.",
    },
    cooking: {
      general: [
        "Consulting the broth…",
        "Seasoning the response…",
        "Applying a reasonable amount of engineering…",
        "Looking for the simplest solution. Suspicious…",
        "Performing a completely unnecessary noodle review…",
      ],
      projects: ["Emptying the pockets…", "Indexing side quests…", "Checking which ones actually shipped…"],
      personal: ["Consulting the human…", "Checking the facts against the source…"],
      architecture: ["Asking what happens if this breaks…", "Checking how the pieces fit…"],
      system: ["Reading the manual so you don't have to…"],
    },
    deploying: "Deploying coping mechanism: {id}",
    greetings: [
      "Hey, human. The noodles are warm.",
      "A social interaction. Unexpected, but welcome.",
      "Hello. Welcome to after hours.",
      "Hey. What questionable side quest brings you here?",
      "Hi. The kettle's on.",
      "Hello. You've reached aclt.dev. Mostly noodles.",
    ],
    greetingNext: "Take some free shit, borrow a coping mechanism, or just ask for something.",
    thanks: ["You're welcome. Tips are accepted in noodles.", "Anytime. The broth's still warm."],
    fallback: [
      "That one isn't in the broth.",
      "No record of that. I only know what's on this site.",
      "I could make something up. I've been told not to.",
      "No idea. Refreshingly honest, though.",
    ],
    fallbackNear: "These might be closer:",
    fallbackNone: "I only answer from what's on this site. These are safer ground:",
    notFound: "Nothing on the workbench by that name.",
    clarify: "That could be a few things. Which one?",
    suggests: "today's questionable suggestion",
    groups: { explore: "explore", coping: "coping mechanisms", session: "session" },
    chosen: "Back to sensible.",
  },
  {
    id: "architect",
    label: "CrisGPT-Architect",
    tagline: "Structured. Trade-offs, boundaries, opinions.",
    sample: "No additional abstractions required.",
    techFirst: true,
    asideFrom: 1,
    asideRate: 0.6,
    asideLabel: "adr",
    mark: "§",
    asides: {
      general: [
        "Decision recorded. Status: accepted, pending regret.",
        "Assumption: you wanted the simple version. Trade-off: the simple version.",
        "Consider what happens if this breaks. Then consider whether you care.",
        "Let's establish the boundaries before someone introduces Kafka.",
      ],
      projects: [
        "Bounded contexts: one per side quest. Coupling: a single tired maintainer.",
        "Single point of failure identified. It is the author.",
        "Each project is independently deployable. None are independently staffed.",
      ],
      personal: [
        "Component diagram of the author: one box, many responsibilities.",
        "Interface is stable. Implementation varies with sleep.",
      ],
      architecture: [
        "Finally, a question in scope.",
        "The pieces fit. The question is for how long.",
        "Every statement here has a counterexample in production somewhere.",
      ],
    },
    commentary: false,
    moods: {
      night: ["Incidents at this hour belong to whoever's on call.", "The pager is not an architecture."],
      early: ["Cold start in progress.", "Warm-up requests only until coffee."],
      work: ["No additional abstractions required.", "Scope is under control. For now.", "One boundary, clearly drawn."],
      lunch: ["Lunch is a hard dependency.", "Scheduled downtime: lunch."],
      weekend: ["Weekend traffic is not covered by any SLA.", "Maintenance window: open."],
      evening: ["Office hours have been decommissioned.", "Out of business scope. Into personal scope."],
      late: ["Tomorrow is a separate deployment.", "Shipping now would be a decision. Noted."],
    },
    placeholder: {
      welcome: "State the requirement, or type / for commands",
      short: "Requirement, or /",
      session: "Next requirement, or / for commands",
      idle: "Idle. All resources released.",
    },
    cooking: {
      general: [
        "Establishing boundaries before someone introduces Kafka…",
        "Separating concerns…",
        "Resisting the urge to introduce another abstraction…",
        "Checking whether this needs a queue. It does not…",
        "Drawing one box. Deleting the second…",
      ],
      projects: ["Mapping the side quests to their bounded contexts…", "Reading the release notes nobody reads…"],
      personal: ["Assembling a person from primary sources…", "Separating the person from the projects…"],
      architecture: ["Simmering architectural decisions…", "Drawing the diagram, then the diagram of the diagram…"],
      system: ["Reading the specification…"],
    },
    deploying: "Mounting coping mechanism: {id}",
    greetings: [
      "Hello. Handshake complete.",
      "Connection established. Latency: human.",
      "Hi. Let's establish the boundaries before someone introduces Kafka.",
      "Hello. Requirements first, then noodles.",
    ],
    greetingNext: "Three entry points: free software, tools for specific problems, or a plain question.",
    thanks: ["Acknowledged. Closing the ticket.", "Received. No further action required."],
    fallback: [
      "Out of scope. I only answer from what's on this site.",
      "No such requirement in this system. It answers from its own content.",
      "Unsupported input. I'd rather say so than invent an interface.",
    ],
    fallbackNear: "Nearest supported interfaces:",
    fallbackNone: "Known boundaries: this site, its tools, its author. Start here:",
    notFound: "No route registered for that.",
    clarify: "Ambiguous requirement. Pick the interface you meant:",
    suggests: "recommended entry point",
    groups: { explore: "entry points", coping: "utilities", session: "session" },
    chosen: "Boundaries established.",
  },
  {
    id: "unhinged",
    label: "CrisGPT-Unhinged",
    tagline: "Same facts. Considerably less restraint.",
    sample: "HR has been notified.",
    asideFrom: 1,
    asideRate: 0.85,
    asideLabel: "intrusive thought",
    mark: "‽",
    asides: {
      general: [
        "What if the whole site were an event stream. What if you are an event.",
        "This could all be one very large YAML file. It nearly was.",
        "Somewhere a load balancer is balancing nothing. Think about that.",
        "Your calendar thinks you're in a meeting right now. Are you?",
      ],
      projects: [
        "None of these is the main quest. There is no main quest.",
        "Every one of these could be rewritten in Rust. Some already were. It begins.",
        "The free shit is a monorepo of the mind.",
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
    commentary: true,
    moods: {
      night: ["Sleep is a legacy dependency.", "The void has excellent uptime."],
      early: ["Nobody should be awake. And yet.", "The coffee is load-bearing."],
      work: ["HR has been notified.", "Your manager thinks this is a dashboard.", "This tab is now part of your job."],
      lunch: ["Eat. Capitalism can wait an hour.", "Lunch is the only meeting that matters."],
      weekend: ["It's the weekend. Capitalism is buffering.", "Unpaid hours, voluntarily. Iconic."],
      evening: ["Officially after hours. Unofficially, always.", "The office is closed. The brain didn't get the memo."],
      late: ["Unfortunately operational.", "Professionalism sold separately."],
    },
    placeholder: {
      welcome: "Overshare, or type / for commands",
      short: "Overshare, or /",
      session: "Go on. Or type / for commands",
      idle: "The broth is staring back.",
    },
    cooking: {
      general: [
        "Violating the CAP theorem emotionally…",
        "Introducing Kafka to a problem that didn't have one…",
        "Creating seven microservices to boil water…",
        "Challenging decisions made in 2017…",
        "Opening a rabbit hole inside another rabbit hole…",
        "The intrusive architectural thoughts are winning…",
      ],
      projects: ["Auditing every side quest for scope creep…", "Counting repositories. Avoiding eye contact…"],
      personal: ["Performing a root cause analysis on a person…", "Consulting the human. The human is eating…"],
      architecture: ["Scaling the broth horizontally…", "Achieving exactly-once noodle consumption. Allegedly…"],
      system: ["Reading the manual. Ignoring it…"],
    },
    deploying: "Deploying coping mechanism: {id}. Godspeed.",
    greetings: [
      "Oh, a human. Act natural.",
      "Hi. You're the most interesting thing to happen to this tab all day.",
      "Hello. I've been staring at this broth for hours.",
      "Hey. Your manager can't see this tab. Probably.",
    ],
    greetingNext: "Grab free software, borrow a coping mechanism, or stare into the broth with me.",
    thanks: ["Gratitude detected. Logging it before HR finds out.", "Stop, you'll make the noodles blush."],
    fallback: [
      "That's a little outside my questionable area of expertise.",
      "I could make something up. I've been forbidden. Legally.",
      "No idea, and I refuse to hallucinate on a weeknight.",
    ],
    fallbackNear: "Here's something I can actually help with:",
    fallbackNone: "Here's something I can actually help with:",
    notFound: "That command doesn't exist. Yet. Don't get ideas.",
    clarify: "Could be a few things. Pick your poison:",
    suggests: "unsolicited",
    groups: { explore: "the goods", coping: "coping mechanisms", session: "escape hatches" },
    chosen: "Restraint has left.",
  },
];

export const DEFAULT_MODEL: ModelId = "crisgpt";

export function modelOf(id: ModelId): Model {
  return MODELS.find((m) => m.id === id) ?? MODELS[0];
}

/** "architect", "CrisGPT-Unhinged", "default" → a model id. */
export function parseModel(text: string): ModelId | undefined {
  const key = text.toLowerCase().replace(/^crisgpt[-\s]?/, "").replace(/[^a-z0-9]/g, "");
  if (!key) return text.trim() ? "crisgpt" : undefined;
  if (key === "default" || key === "balanced") return "crisgpt";
  return MODELS.find((m) => m.id === key || m.id.startsWith(key))?.id;
}

/**
 * A personality as stored by an older visit. Overthinking was the Architect's
 * suspicion without the structure; Uncaffeinated and the 2 AM one were the
 * default saying less, which is what Instant is for.
 */
export function migrateModel(value: unknown): ModelId | undefined {
  if (value === "overthinking") return "architect";
  if (value === "uncaffeinated" || value === "2am") return "crisgpt";
  return MODELS.some((m) => m.id === value) ? (value as ModelId) : undefined;
}
