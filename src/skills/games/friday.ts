/**
 * Friday Deployment Simulator: the story as plain data. Scenes have two to
 * four choices; a choice moves the meters and goes to the next scene, or to
 * the first branch whose condition the meters meet. Endings are scenes with
 * no choices. friday.test.ts walks every path.
 *
 * The game rewards what works in real life: reading the diff, splitting the
 * migration, flags, logs, rollbacks, saying no and going home.
 */

export type Meter = "stability" | "morale" | "confidence" | "time";
export type Meters = Record<Meter, number>;

/** Minutes until 6:00 PM, when the weekend officially begins. */
const WEEKEND = 18 * 60;

export const START: Meters = { stability: 5, morale: 6, confidence: 5, time: 120 };

export const METER_LABEL: Record<Meter, string> = {
  stability: "Production stability",
  morale: "Engineering morale",
  confidence: "Stakeholder confidence",
  time: "Time until the weekend",
};

/** Stability, morale and confidence run 0..10; time is minutes and may go negative. */
export const METER_MAX = { stability: 10, morale: 10, confidence: 10, time: 120 } as const;

interface Branch {
  /** Taken when the meter is at least / below the value. No condition: always. */
  when?: { meter: Meter; atLeast?: number; below?: number };
  to: string;
}

export interface Choice {
  label: string;
  effects: Partial<Meters>;
  to: string | Branch[];
  /** What happens, in a line. Shown in the log. */
  result: string;
}

export interface Scene {
  id: string;
  text: string[];
  choices: Choice[];
  /** Only on endings. */
  ending?: {
    banner: string;
    /** Fixed verdicts, as printed on the ending card. */
    rows: [string, string][];
    lines: string[];
    tone: "good" | "fine" | "bad";
  };
}

const scenes: Scene[] = [
  {
    id: "start",
    text: [
      "It is 4:00 PM on a Friday. The release is 'basically done'.",
      "The stakeholder would like it live 'before the weekend, if possible'. It is always possible. That is the problem.",
      "You open the diff. Near the bottom: a database migration nobody mentioned. It renames a column the running version still reads.",
    ],
    choices: [
      {
        label: "Split it: add the new column now, drop the old one next week",
        effects: { stability: 2, time: -20 },
        to: "staging",
        result: "The migration is now two boring migrations. Boring is the goal.",
      },
      {
        label: "Run it during the deploy. The old pods will drain quickly. Probably.",
        effects: { stability: -2, time: -5 },
        to: "staging",
        result: "The plan now depends on the word 'probably'.",
      },
      {
        label: "That is not a Friday change. Suggest Monday morning.",
        effects: { stability: 1, confidence: -1, morale: 1, time: -5 },
        to: "pushback",
        result: "You type 'Can we do this Monday at 10?' and press enter before you can reconsider.",
      },
    ],
  },
  {
    id: "pushback",
    text: [
      "The stakeholder replies within seconds: 'It's a small change. Can't we just push it?'",
      "It is a small change. It also contains a migration.",
    ],
    choices: [
      {
        label: "Explain the risk in one paragraph: the migration, the weekend, who gets paged",
        effects: { confidence: 2, time: -10 },
        to: "monday",
        result: "Specifics work better than reluctance. They usually do.",
      },
      {
        label: "Offer a compromise: ship it today behind a flag, turned off",
        effects: { confidence: 1, time: -10 },
        to: "stakeholder",
        result: "A flag lets the code go out without the risk going out with it.",
      },
      {
        label: "Give in. It's probably fine.",
        effects: { morale: -2, confidence: 1, stability: -2 },
        to: "stakeholder",
        result: "Somewhere, an on-call phone charges itself in anticipation.",
      },
    ],
  },
  {
    id: "monday",
    text: [
      "The stakeholder agrees to Monday at 10, with everyone awake.",
      "Then, as a gift: 'While you're at it, could the checkout button say \"Buy now\" instead of \"Buy\"?'",
    ],
    choices: [
      {
        label: "Put it in the ticket for Monday",
        effects: { morale: 1, time: -5 },
        to: "handover",
        result: "It is written down, so you no longer have to remember it.",
      },
      {
        label: "Change it now so Monday is lighter",
        effects: { morale: -1, time: -20 },
        to: "handover",
        result: "One word, one pull request, one review, twenty minutes.",
      },
    ],
  },
  {
    id: "handover",
    text: ["It is late afternoon. You could leave now. The deploy checklist is still open in a tab."],
    choices: [
      {
        label: "Write down the rollback steps for Monday, then leave",
        effects: { stability: 1, time: -10 },
        to: "postponed",
        result: "Monday's deploy now has a rollback plan that is not a feeling.",
      },
      {
        label: "Close the laptop",
        effects: { morale: 1 },
        to: "postponed",
        result: "The laptop closes. Nothing pages anyone.",
      },
    ],
  },
  {
    id: "staging",
    text: [
      "Staging passed. Staging is also suspiciously different from production:",
      "an older database version, half the environment variables, and a feature flag that is on there and off in prod.",
    ],
    choices: [
      {
        label: "Diff the two configs before trusting the test run",
        effects: { stability: 2, time: -20 },
        to: "dependency",
        result: "Two differences matter. You now know which two.",
      },
      {
        label: "It passed on staging. Close enough.",
        effects: { stability: -2, time: -5 },
        to: "dependency",
        result: "Staging has been told it is representative. It nodded politely.",
      },
      {
        label: "Fix staging properly first",
        effects: { stability: 2, morale: -1, time: -45 },
        to: "dependency",
        result: "Staging is better now. The afternoon is shorter.",
      },
    ],
  },
  {
    id: "dependency",
    text: [
      "A dependency got a minor version bump in this release.",
      "Its changelog says 'small breaking change'. Those words should not be next to each other.",
    ],
    choices: [
      {
        label: "Pin the old version. Upgrade it next week, on its own.",
        effects: { stability: 1, time: -10 },
        to: "monitoring",
        result: "One less thing changing at once.",
      },
      {
        label: "Read the changelog and fix the two call sites it breaks",
        effects: { stability: 2, morale: -1, time: -25 },
        to: "monitoring",
        result: "The changelog was accurate. That is rarer than it should be.",
      },
      {
        label: "Semver is a suggestion. Leave it.",
        effects: { stability: -3 },
        to: "monitoring",
        result: "The suggestion has been noted and ignored.",
      },
    ],
  },
  {
    id: "monitoring",
    text: [
      "Monitoring is technically present.",
      "The dashboard was last edited two years ago. The alerts channel is muted. Nobody remembers by whom.",
    ],
    choices: [
      {
        label: "Unmute the alerts and open the logs in a tab you will actually watch",
        effects: { stability: 1, time: -10 },
        to: "stakeholder",
        result: "If something breaks, you will hear about it from a machine and not a customer.",
      },
      {
        label: "Add one health check for the thing you changed",
        effects: { stability: 2, time: -20 },
        to: "stakeholder",
        result: "The new check is small, specific and currently green.",
      },
      {
        label: "No news is good news",
        effects: { stability: -1, morale: 1 },
        to: "stakeholder",
        result: "No news is also what a muted channel sounds like.",
      },
    ],
  },
  {
    id: "stakeholder",
    text: [
      "A message from the stakeholder: 'Tiny thing. Can we also change the checkout button text? It's just text.'",
      "It is not in the release. It is never just text.",
    ],
    choices: [
      {
        label: "No, kindly. It goes in the next release.",
        effects: { confidence: -1, morale: 1, time: -5 },
        to: "rollback",
        result: "'No, but Monday' is a complete sentence.",
      },
      {
        label: "Put it behind the same flag, off by default",
        effects: { confidence: 1, time: -15 },
        to: "rollback",
        result: "It ships. Nobody sees it until someone decides they should.",
      },
      {
        label: "Sure. It's just text.",
        effects: { stability: -1, confidence: 2, morale: -1, time: -15 },
        to: "rollback",
        result: "The text change touches a translation file and a snapshot test. Of course it does.",
      },
    ],
  },
  {
    id: "rollback",
    text: ["You check the rollback plan. It consists of optimism.", "Specifically, one line in the runbook: 'revert if bad'."],
    choices: [
      {
        label: "Write the real steps and try the rollback on staging",
        effects: { stability: 2, time: -20 },
        to: "go",
        result: "The rollback works. You have watched it work. That is different from believing it would.",
      },
      {
        label: "Check the previous image is still tagged and you know the command",
        effects: { stability: 1, time: -5 },
        to: "go",
        result: "It is there. So is the command, now in your clipboard.",
      },
      {
        label: "Optimism has worked before",
        effects: { stability: -2 },
        to: "go",
        result: "Optimism has also not worked before. It does not keep records.",
      },
    ],
  },
  {
    id: "go",
    text: ["Everything you are going to know before deploying, you now know.", "The pipeline is waiting for a button."],
    choices: [
      {
        label: "Deploy behind a feature flag, off by default",
        effects: { time: -15 },
        to: [{ when: { meter: "stability", atLeast: 4 }, to: "flagged" }, { to: "watch" }],
        result: "The code goes out dark. The flag stays off.",
      },
      {
        label: "Deploy for real and watch the dashboards",
        effects: { time: -20 },
        to: [
          { when: { meter: "time", below: 0 }, to: "saturday" },
          { when: { meter: "stability", atLeast: 8 }, to: "clean" },
          { when: { meter: "stability", atLeast: 5 }, to: "survived" },
          { when: { meter: "stability", atLeast: 2 }, to: "watch" },
          { to: "incident" },
        ],
        result: "You press the button. The progress bar begins its slow walk.",
      },
      {
        label: "On reflection: Monday morning",
        effects: { confidence: -1, morale: 2 },
        to: "postponed",
        result: "Deciding not to deploy is still a decision, and often the best one.",
      },
    ],
  },
  {
    id: "watch",
    text: ["Five minutes in, the error rate starts climbing. Slowly, then less slowly.", "The stakeholder has reacted to the release announcement with a rocket."],
    choices: [
      {
        label: "Roll back now. Investigate after.",
        effects: { stability: 3, confidence: -1, time: -10 },
        to: "rolledback",
        result: "The rollback is the boring button. You press it.",
      },
      {
        label: "Read the logs first, then roll back",
        effects: { stability: 3, morale: 1, time: -15 },
        to: "rolledback",
        result: "The logs name the problem in one line. You roll back and copy the line into a ticket.",
      },
      {
        label: "Hotfix forward. How hard can it be?",
        effects: { stability: -2, morale: -2, time: -90 },
        to: [{ when: { meter: "stability", atLeast: 2 }, to: "saturday" }, { to: "incident" }],
        result: "It can be quite hard.",
      },
    ],
  },
  {
    id: "postponed",
    text: [],
    choices: [],
    ending: {
      banner: "DEPLOYMENT POSTPONED",
      rows: [
        ["Production stability", "Unchanged"],
        ["Engineering morale", "Intact"],
        ["Stakeholder confidence", "Briefly shaken, then fine"],
      ],
      lines: [
        "The release goes out Monday at 10 AM, with everyone awake and the migration in two halves.",
        "Nothing happens. This is the best possible outcome, and nobody will ever thank you for it.",
      ],
      tone: "good",
    },
  },
  {
    id: "flagged",
    text: [],
    choices: [],
    ending: {
      banner: "DEPLOYMENT COMPLETE, QUIETLY",
      rows: [
        ["Production stability", "Untroubled"],
        ["Engineering morale", "Smug, quietly"],
        ["Stakeholder confidence", "Satisfied it is 'live'"],
      ],
      lines: [
        "The feature is in production and nobody can see it.",
        "On Monday you turn it on for one percent of users, then more. Decoupling deploy from release: the only magic trick in this industry that works every time.",
      ],
      tone: "good",
    },
  },
  {
    id: "clean",
    text: [],
    choices: [],
    ending: {
      banner: "DEPLOYMENT COMPLETE",
      rows: [
        ["Production stability", "Boring"],
        ["Engineering morale", "Good"],
        ["Stakeholder confidence", "High, and earned"],
      ],
      lines: ["The graphs do nothing. The alerts say nothing. You did the work before pressing the button, so the button was boring.", "You may now leave. Do it before someone thanks you in a channel."],
      tone: "good",
    },
  },
  {
    id: "survived",
    text: [],
    choices: [],
    ending: {
      banner: "DEPLOYMENT COMPLETE",
      rows: [
        ["Production stability", "Questionable"],
        ["Engineering morale", "Recovering"],
        ["Stakeholder confidence", "Unreasonably high"],
      ],
      lines: ["You have survived Friday.", "Please do not make this a habit."],
      tone: "fine",
    },
  },
  {
    id: "rolledback",
    text: [],
    choices: [],
    ending: {
      banner: "ROLLBACK COMPLETE",
      rows: [
        ["Production stability", "Restored"],
        ["Engineering morale", "Relieved"],
        ["Stakeholder confidence", "Awaiting a short explanation"],
      ],
      lines: [
        "Production is exactly as it was at 3:59 PM. That counts as a win.",
        "The incident notes can wait until Monday. The line from the logs is already in the ticket.",
      ],
      tone: "fine",
    },
  },
  {
    id: "saturday",
    text: [],
    choices: [],
    ending: {
      banner: "IT IS NOW SATURDAY",
      rows: [
        ["Production stability", "Eventually fine"],
        ["Engineering morale", "Asleep at the desk"],
        ["Stakeholder confidence", "Unaware anything happened"],
      ],
      lines: ["Everything works. It is 2:13 AM.", "The weekend has been reduced to a weekend-shaped remainder."],
      tone: "bad",
    },
  },
  {
    id: "incident",
    text: [],
    choices: [],
    ending: {
      banner: "INCIDENT IN PROGRESS",
      rows: [
        ["Production stability", "Theoretical"],
        ["Engineering morale", "Offline"],
        ["Stakeholder confidence", "Pending a meeting"],
      ],
      lines: [
        "The migration, the dependency and the muted alerts met each other in production.",
        "Your weekend has been moved to a later sprint. The post-incident review will be blameless. You will still be in it.",
      ],
      tone: "bad",
    },
  },
];

export const SCENES: Record<string, Scene> = Object.fromEntries(scenes.map((s) => [s.id, s]));
export const FIRST = "start";

function clamp(meter: Meter, value: number): number {
  return meter === "time" ? value : Math.max(0, Math.min(METER_MAX[meter], value));
}

export function apply(meters: Meters, effects: Partial<Meters>): Meters {
  const next = { ...meters };
  for (const [meter, delta] of Object.entries(effects) as [Meter, number][]) next[meter] = clamp(meter, next[meter] + delta);
  return next;
}

/** Where a choice leads, given the meters after its effects. */
export function destination(choice: Choice, meters: Meters): string {
  if (typeof choice.to === "string") return choice.to;
  for (const branch of choice.to) {
    const w = branch.when;
    if (!w) return branch.to;
    const v = meters[w.meter];
    if ((w.atLeast === undefined || v >= w.atLeast) && (w.below === undefined || v < w.below)) return branch.to;
  }
  return choice.to[choice.to.length - 1].to;
}

/** Every scene a choice could lead to, whatever the meters. */
export function targets(choice: Choice): string[] {
  return typeof choice.to === "string" ? [choice.to] : choice.to.map((b) => b.to);
}

/** "4:35 PM", from the minutes left until 6 PM. */
export function clock(time: number): string {
  const minutes = WEEKEND - time;
  const h = Math.floor(minutes / 60) % 24;
  const m = ((minutes % 60) + 60) % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** One meter's trace on the post-incident graph: points from 0 (floor) to 1 (its max), one per step. */
export interface Trace {
  meter: Meter;
  points: { x: number; y: number }[];
}

/**
 * The run as a monitoring graph: each meter after each decision, the start
 * first, as shares of its maximum (time below zero is past the weekend and
 * stays on the floor). x runs from 0 to 1 across the decisions.
 */
export function traces(history: readonly Meters[]): Trace[] {
  const meters: Meter[] = ["stability", "morale", "confidence", "time"];
  const last = Math.max(1, history.length - 1);
  return meters.map((meter) => ({
    meter,
    points: history.map((m, i) => ({ x: i / last, y: Math.max(0, Math.min(1, m[meter] / METER_MAX[meter])) })),
  }));
}
