import type { Node, RegularId, Said, Scenario, Sky } from "./types";

/**
 * A Bowl of Perspective: the pure half of the conversations. What a node
 * says, which story comes up next, and the checks that keep the authored
 * corpus coherent. The half that keeps time lives in Shop.tsx.
 *
 * Nothing here reads anything about the visitor beyond the buttons they
 * pressed in this visit. No profile, no scores, no guessing.
 */

/** One of a beat's interchangeable wordings. */
export function wording(said: Said, random: () => number = Math.random): string {
  const words = said[1];
  if (typeof words === "string") return words;
  return words[Math.floor(random() * words.length)] ?? words[0];
}

/** What a node says, given what the visitor has said so far this visit. */
export const lines = (node: Node, flags: ReadonlySet<string>): readonly Said[] => (node.recall && flags.has(node.recall.if) ? node.recall.say : node.say);

/** True when nothing follows this node: no question, no carrying on. */
export const final = (node: Node) => !node.ask?.length && !node.next;

// ——— picking what comes up next ———

export interface Book {
  /** The next story of this kind, or nothing if none fits right now. */
  next: (kind: Scenario["kind"], sky: Sky) => Scenario | undefined;
  /** A scene for a particular regular, if there is one. */
  scene: (guest: RegularId, sky: Sky) => Scenario | undefined;
  /** Ids of stories told this visit and before, oldest first, for next time. */
  seen: () => string[];
  /** How far along each regular's small story is, for next time. */
  met: () => Partial<Record<RegularId, number>>;
}

/** How many story ids are remembered between visits. */
export const STORY_MEMORY = 160;

export function createBook(
  all: readonly Scenario[],
  remembered: readonly string[] = [],
  met: Partial<Record<RegularId, number>> = {},
  random: () => number = Math.random,
): Book {
  const before = new Set(remembered);
  const order = [...remembered];
  const now = new Set<string>();
  const chapters = { ...met };
  const advanced = new Set<RegularId>();
  let lastTheme = "";

  const eligible = (story: Scenario, sky: Sky) => {
    if (story.sky && !story.sky.includes(sky)) return false;
    if (story.chapter !== undefined) {
      const guest = story.guest as RegularId;
      if (advanced.has(guest)) return false;
      return story.chapter === (chapters[guest] ?? 0) + 1;
    }
    return true;
  };

  const choose = (pool: Scenario[]): Scenario | undefined => {
    if (!pool.length) return undefined;
    // never heard on any visit first, then heard before, then (once the visit has used everything) anything
    const fresh = pool.filter((story) => !now.has(story.id) && !before.has(story.id));
    const old = pool.filter((story) => !now.has(story.id));
    let bag = fresh.length ? fresh : old.length ? old : pool;
    if (!old.length) for (const story of pool) now.delete(story.id);
    // a different flavour from last time, when there is one
    const varied = bag.filter((story) => story.theme !== lastTheme);
    if (varied.length) bag = varied;
    let roll = random() * bag.reduce((sum, story) => sum + (story.weight ?? 1), 0);
    const pick = bag.find((story) => (roll -= story.weight ?? 1) <= 0) ?? bag[bag.length - 1];
    now.add(pick.id);
    if (!before.has(pick.id)) {
      before.add(pick.id);
      order.push(pick.id);
    }
    lastTheme = pick.theme;
    if (pick.chapter !== undefined && pick.guest) {
      chapters[pick.guest] = pick.chapter;
      advanced.add(pick.guest);
    }
    return pick;
  };

  return {
    next: (kind, sky) => {
      const pool = all.filter((story) => story.kind === kind && eligible(story, sky));
      // a regular's next chapter, when one is due, comes before their ordinary visits
      if (kind === "scene") {
        const due = pool.filter((story) => story.chapter !== undefined);
        if (due.length && random() < 0.45) return choose(due);
      }
      return choose(pool);
    },
    scene: (guest, sky) => choose(all.filter((story) => story.kind === "scene" && story.guest === guest && eligible(story, sky))),
    seen: () => order.slice(-STORY_MEMORY),
    met: () => ({ ...chapters }),
  };
}

// ——— keeping the corpus honest ———

const CAT_SOUNDS = /^(…|mrrp|prrt|mrow|mew|hhh)[.!?…]*$/i;
/** A choice that ends the conversation: the chef answers and asks nothing more. */
const WAYS_OUT = new Set(["decline", "redirect"]);

/** Every way a story is broken. Empty when it's fine. */
export function check(story: Scenario): string[] {
  const problems: string[] = [];
  const where = (id: string) => `${story.id}/${id}`;
  const { nodes } = story;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(story.id)) problems.push(`${story.id}: id should be kebab-case`);
  if (!nodes[story.start]) problems.push(`${story.id}: start "${story.start}" is not a node`);
  if (story.kind === "scene" && !story.guest) problems.push(`${story.id}: a scene needs a guest`);
  if (story.kind !== "scene" && story.guest) problems.push(`${story.id}: only scenes have a guest`);
  if (story.chapter !== undefined && !story.guest) problems.push(`${story.id}: a chapter belongs to a guest`);

  const present = new Set<string>(["chef", "you", "cat", "stage"]);
  if (story.guest) present.add(story.guest);

  for (const [id, node] of Object.entries(nodes)) {
    const said = [...node.say, ...(node.recall?.say ?? [])];
    if (!node.say.length) problems.push(`${where(id)}: says nothing`);
    if (node.ask && node.next) problems.push(`${where(id)}: has both a question and a next`);
    if (node.ask && (node.ask.length < 2 || node.ask.length > 4)) problems.push(`${where(id)}: ${node.ask.length} choices (keep it to 2–4)`);
    if (story.kind === "scene" && node.ask && !node.idle) problems.push(`${where(id)}: a scene that asks needs an idle branch`);
    for (const beat of said) {
      const options = typeof beat[1] === "string" ? [beat[1]] : beat[1];
      if (!options.length) problems.push(`${where(id)}: an empty set of wordings`);
      for (const words of options) {
        if (words !== words.trim() || !words) problems.push(`${where(id)}: untidy words "${words}"`);
        if (words.length > 170) problems.push(`${where(id)}: too long to read at a glance (${words.length})`);
        if (beat[0] === "cat" && !CAT_SOUNDS.test(words)) problems.push(`${where(id)}: the cat said words ("${words}")`);
      }
      if (!present.has(beat[0])) problems.push(`${where(id)}: ${beat[0]} speaks but isn't here`);
      if (beat[0] === "quiet" && story.chapter === undefined) problems.push(`${where(id)}: the quiet regular only speaks in his own story`);
      if (beat[0] === "you") problems.push(`${where(id)}: the visitor's words belong in choices, not in the script`);
    }
    for (const target of [node.next, node.idle, ...(node.ask ?? []).map((choice) => choice.to)]) {
      if (target !== undefined && !nodes[target]) problems.push(`${where(id)}: leads to "${target}", which isn't there`);
    }
    for (const choice of node.ask ?? []) {
      if (choice.say.length > 60) problems.push(`${where(id)}: choice too long for a button ("${choice.say}")`);
      if (nodes[choice.to] && choice.tone && WAYS_OUT.has(choice.tone) && story.kind !== "scene" && !endsQuietly(story, choice.to)) {
        problems.push(`${where(id)}: "${choice.say}" is a way out, but the chef follows it with another question`);
      }
    }
  }

  // reachable, and no way round in circles
  const reached = new Set<string>();
  const visiting = new Set<string>();
  const walk = (id: string) => {
    if (visiting.has(id)) {
      problems.push(`${where(id)}: goes round in a circle`);
      return;
    }
    if (reached.has(id) || !nodes[id]) return;
    reached.add(id);
    visiting.add(id);
    const node = nodes[id];
    for (const target of [node.next, node.idle, ...(node.ask ?? []).map((choice) => choice.to)]) if (target) walk(target);
    visiting.delete(id);
  };
  walk(story.start);
  for (const id of Object.keys(nodes)) if (!reached.has(id)) problems.push(`${where(id)}: can never be reached`);
  return problems;
}

/** Following this node never asks the visitor anything again. */
function endsQuietly(story: Scenario, id: string, depth = 0): boolean {
  const node = story.nodes[id];
  if (!node || depth > 20) return true;
  if (node.ask?.length) return false;
  return node.next ? endsQuietly(story, node.next, depth + 1) : true;
}

/** Problems across the whole corpus: each story, and ids that clash. */
export function checkAll(stories: readonly Scenario[]): string[] {
  const problems = stories.flatMap(check);
  const ids = new Set<string>();
  for (const story of stories) {
    if (ids.has(story.id)) problems.push(`${story.id}: id used twice`);
    ids.add(story.id);
  }
  return problems;
}
