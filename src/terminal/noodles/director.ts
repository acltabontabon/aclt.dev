import { wording } from "./talk";
import type { DishId, Effect, Face, Node, RegularId, Scenario, Sky, Theme } from "./types";

/**
 * The director: what happens in the shop, in what order, with nobody
 * required to do anything. A scene is a short script: people come in, the
 * chef cooks, they talk (or don't), they eat, they leave. Scripts are plain
 * data, written in stories/ or converted here from the older conversations
 * (which had the visitor answering; now a customer does).
 *
 * This file is pure: it turns stories into scripts, picks the next one,
 * and checks them. The part that keeps time is in Shop.tsx.
 */

export type Speaker = "chef" | "cat" | RegularId;

/** What someone at the counter is doing while a step lasts. */
export type Pose = "sit" | "eat" | "drink" | "talk" | "laugh" | "listen" | "look" | "pay" | "still";

export type Step =
  /** Someone walks in and sits down (a free stool is found for them). */
  | { do: "enter"; who: RegularId }
  /** Already there when the scene starts, halfway through a bowl. */
  | { do: "seated"; who: RegularId }
  /** The chef cooks for them and sets the bowl down. */
  | { do: "order"; who: RegularId; dish?: DishId }
  | { do: "say"; who: Speaker; words: string; face?: Face }
  /** A short line of narration, in the quiet part of the picture. */
  | { do: "narrate"; words: string }
  /** Someone does something for a while: eats, laughs, looks out of the window. */
  | { do: "pose"; who: RegularId; pose: Pose; seconds: number }
  /** The chef, without a word: a look, or a chore. */
  | { do: "chef"; face?: Face; act?: "stir" | "wipe" | "serve" | "rest"; seconds: number }
  /** Without a word: another egg, or tea. */
  | { do: "extra"; who: RegularId; what: "egg" | "tea" }
  | { do: "wait"; seconds: number }
  /** Something visible happens (see Effect). */
  | { do: "effect"; what: Effect }
  /** A camera suggestion, honoured in the cinematic mode only. */
  | { do: "shot"; on: "speaker" | "room" | "window" | "cat" | "street" | "bowl" };

export interface Script {
  id: string;
  /** Who is in it. At most three: there are three stools. */
  cast: RegularId[];
  steps: Step[];
  weight?: number;
  sky?: readonly Sky[];
  /** For a regular's story told over several visits. */
  chapter?: number;
  /** Whom the chapter belongs to. */
  arc?: RegularId;
  /** How long they stay eating afterwards, in seconds (default 40–90). */
  linger?: [number, number];
}

// ——— little builders, so scripts read like scripts ———

export const enter = (who: RegularId): Step => ({ do: "enter", who });
export const seated = (who: RegularId): Step => ({ do: "seated", who });
export const order = (who: RegularId, dish?: DishId): Step => ({ do: "order", who, dish });
export const say = (who: Speaker, words: string, face?: Face): Step => ({ do: "say", who, words, face });
export const narrate = (words: string): Step => ({ do: "narrate", words });
export const pose = (who: RegularId, what: Pose, seconds: number): Step => ({ do: "pose", who, pose: what, seconds });
export const chef = (seconds: number, face?: Face, act?: "stir" | "wipe" | "serve" | "rest"): Step => ({ do: "chef", seconds, face, act });
export const extra = (who: RegularId, what: "egg" | "tea"): Step => ({ do: "extra", who, what });
export const wait = (seconds: number): Step => ({ do: "wait", seconds });
export const shot = (on: Extract<Step, { do: "shot" }>["on"]): Step => ({ do: "shot", on });

// ——— the older conversations, retold between other people ———

const WORKERS: RegularId[] = ["office", "junior", "senior", "astronaut", "pm", "student", "carlo", "bea", "consultant", "maximalist"];
const ANYONE: RegularId[] = ["office", "student", "nurse", "elder", "baker", "solo", "bea", "carlo", "tita", "rider", "senior", "junior", "dad"];
const ODD: RegularId[] = ["mystic", "rider", "tita", "student", "office", "astronaut", "junior", "elder"];

const CAST_FOR: Record<Theme, RegularId[]> = {
  meetings: WORKERS,
  incidents: WORKERS,
  architecture: ["astronaut", "senior", "junior", "office", "carlo", "consultant"],
  ai: ["maximalist", "junior", "senior", "office", "student", "pm"],
  leadership: ["office", "senior", "pm", "bea", "carlo", "nurse"],
  career: ANYONE,
  side: ["junior", "student", "office", "baker", "carlo", "senior"],
  life: ANYONE,
  philosophy: ANYONE,
  absurd: ODD,
  kitchen: ANYONE,
};

const pick = <T>(items: readonly T[], random: () => number): T => items[Math.floor(random() * items.length)];

/**
 * One telling of an older story, with a customer saying what the visitor
 * used to choose. Each telling may take a different branch.
 */
export function retell(story: Scenario, random: () => number = Math.random): Script {
  const guest: RegularId = story.guest ?? pick(CAST_FOR[story.theme], random);
  const steps: Step[] = [];
  const halfway = random() < 0.25;
  steps.push(halfway ? seated(guest) : enter(guest));
  if (!halfway) steps.push(order(guest));
  steps.push(wait(3 + random() * 6));

  const said = (beat: Node["say"][number]) => {
    const [who, , face] = beat;
    const words = wording(beat, random);
    if (who === "stage") return narrate(words);
    if (who === "you") return say(guest, words);
    return say(who as Speaker, words, face);
  };

  let id: string | undefined = story.start;
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const node: Node | undefined = story.nodes[id];
    if (!node) break;
    if (node.do) steps.push({ do: "effect", what: node.do });
    steps.push(...node.say.map(said));
    if (node.next) {
      id = node.next;
      continue;
    }
    if (!node.ask?.length) break;
    if (story.kind === "scene") {
      // the regulars' own scenes always had a way to carry on without anyone
      id = node.idle;
      continue;
    }
    const options = node.ask.filter((choice) => choice.tone !== "decline" && choice.tone !== "redirect");
    const choice = pick(options.length ? options : node.ask, random);
    steps.push(wait(1 + random() * 2), say(guest, choice.say));
    id = choice.to;
  }
  return { id: `re-${story.id}`, cast: [guest], steps, weight: story.weight, sky: story.sky, chapter: story.chapter, arc: story.chapter ? story.guest : undefined };
}

// ——— picking what happens next ———

export interface Playlist {
  next: (sky: Sky, free: number, present: ReadonlySet<RegularId>) => Script | undefined;
  seen: () => string[];
  met: () => Partial<Record<RegularId, number>>;
}

/**
 * A shuffle bag over scripts: new ones first, ones seen on earlier visits
 * later, a regular's chapters in order and one per visit, never someone
 * who is already sitting there, never more people than free stools.
 */
export function createPlaylist(
  all: readonly (Script | (() => Script))[],
  remembered: readonly string[] = [],
  met: Partial<Record<RegularId, number>> = {},
  random: () => number = Math.random,
): Playlist {
  const before = new Set(remembered);
  const order = [...remembered];
  const now = new Set<string>();
  const chapters = { ...met };
  const advanced = new Set<RegularId>();
  // retellings are drawn fresh each time, so the same story may take another branch
  const draw = (entry: Script | (() => Script)) => (typeof entry === "function" ? entry() : entry);
  const sample = all.map(draw);

  return {
    next(sky, free, present) {
      const fits = sample
        .map((script, i) => [script, i] as const)
        .filter(([script]) => {
          if (script.cast.length > free) return false;
          if (script.cast.some((who) => present.has(who))) return false;
          if (script.sky && !script.sky.includes(sky)) return false;
          if (script.chapter !== undefined && script.arc) {
            if (advanced.has(script.arc)) return false;
            return script.chapter === (chapters[script.arc] ?? 0) + 1;
          }
          return true;
        });
      if (!fits.length) return undefined;
      const fresh = fits.filter(([script]) => !now.has(script.id) && !before.has(script.id));
      const unheard = fits.filter(([script]) => !now.has(script.id));
      if (!unheard.length) fits.forEach(([script]) => now.delete(script.id));
      const bag = fresh.length ? fresh : unheard.length ? unheard : fits;
      let roll = random() * bag.reduce((sum, [script]) => sum + (script.weight ?? 1), 0);
      const [chosen, index] = bag.find(([script]) => (roll -= script.weight ?? 1) <= 0) ?? bag[bag.length - 1];
      now.add(chosen.id);
      if (!before.has(chosen.id)) {
        before.add(chosen.id);
        order.push(chosen.id);
      }
      if (chosen.chapter !== undefined && chosen.arc) {
        chapters[chosen.arc] = chosen.chapter;
        advanced.add(chosen.arc);
      }
      // the next telling of a retold story may go another way
      sample[index] = draw(all[index]);
      return chosen;
    },
    seen: () => order.slice(-200),
    met: () => ({ ...chapters }),
  };
}

// ——— keeping scripts coherent ———

/** Everything wrong with a script: people who speak without being there, too many people, nothing to watch. */
export function checkScript(script: Script): string[] {
  const problems: string[] = [];
  const cast = new Set(script.cast);
  if (cast.size > 3) problems.push(`${script.id}: ${cast.size} people, and only three stools`);
  if (!script.steps.length) problems.push(`${script.id}: nothing happens`);
  const arrived = new Set<RegularId>();
  for (const step of script.steps) {
    if (step.do === "enter" || step.do === "seated") {
      if (!cast.has(step.who)) problems.push(`${script.id}: ${step.who} comes in but isn't in the cast`);
      if (arrived.has(step.who)) problems.push(`${script.id}: ${step.who} arrives twice`);
      arrived.add(step.who);
      continue;
    }
    const who = "who" in step ? step.who : undefined;
    if (who && who !== "chef" && who !== "cat" && !arrived.has(who)) problems.push(`${script.id}: ${who} acts before arriving (${step.do})`);
    if (step.do === "say" || step.do === "narrate") {
      if (!step.words.trim()) problems.push(`${script.id}: an empty line`);
      if (step.words.length > 170) problems.push(`${script.id}: a line too long to read at a glance`);
    }
    if ((step.do === "wait" || step.do === "pose" || step.do === "chef") && (step.seconds <= 0 || step.seconds > 120)) problems.push(`${script.id}: an odd duration (${step.seconds}s)`);
  }
  for (const who of cast) if (!arrived.has(who)) problems.push(`${script.id}: ${who} never arrives`);
  return problems;
}
