import type { Kind } from "./varieties";

/**
 * The bowl's remarks: short, dry, now and then absurd, now and then quietly
 * true. They come rarely (most things happen in silence), never twice in a
 * row of visits if it can be helped, and never ask anything of anyone.
 */

export type Moment = "eat" | "stir" | "refill" | "empty" | "idle" | Kind | "egg-eaten" | "cat" | "duck" | "heart" | "endless" | "word" | "forbidden" | "variety";

const EAT = [
  "A noodle well spent.",
  "Consumption successful. No retrospective required.",
  "A perfectly reasonable use of your time.",
  "Nothing was optimized. Beautiful.",
  "Another noodle has fulfilled its purpose.",
  "No architectural decisions were made.",
  "You have successfully eaten fictional carbohydrates.",
  "The noodles appreciate your contribution.",
  "Shipped. To your stomach. No rollback plan.",
  "That noodle had a good life. Mostly in broth.",
  "Deployed to production. Production is you.",
  "Latency: one slurp.",
  "Eaten without a single meeting about it.",
  "The noodle did not ask for feedback. Respect.",
  "Delivered on time, which is a first for anything here.",
  "No tickets were closed. A noodle was.",
  "Exactly one noodle fewer. The universe adjusts.",
  "That counts as dinner, legally.",
  "A small win. Unreported.",
  "Mouth-first development.",
  "That one was al dente in spirit.",
  "Somebody, somewhere, would call this a sprint. It was a slurp.",
  "Hindi na kailangan ng approval. Kinain mo na.",
  "Masarap. No further comment from the committee.",
];

const STIR = [
  "Introducing a reasonable amount of chaos.",
  "Consulting the broth...",
  "Redistributing complexity.",
  "The noodles have been rearranged. Management is satisfied.",
  "This is not a distributed system. Please leave it alone.",
  "The broth remains eventually delicious.",
  "No Kubernetes clusters were required.",
  "Some problems can be stirred.",
  "Load balancing the noodles.",
  "Everything is moving and nothing has changed. Like a reorg.",
  "The broth has been refactored. Behaviour unchanged.",
  "Stirring counter-clockwise for luck. Probably.",
  "Gentle turbulence. Fully within tolerances.",
  "A whirlpool of zero consequence.",
  "The egg is going round again. It doesn't mind.",
  "Hinahalo lang. Walang drama.",
];

const REFILL = [
  "Horizontal noodle scaling initiated.",
  "Additional capacity provisioned.",
  "Another bowl. No justification required.",
  "We support unlimited refills, not unlimited meetings.",
  "A rare infrastructure upgrade that actually makes sense.",
  "The kitchen has achieved elastic scalability.",
  "Your noodle subscription has been renewed.",
  "Fresh noodles, same bowl, no migration plan.",
  "More noodles. The only roadmap item.",
  "Refill approved by a committee of one.",
  "Isa pang bowl? Sige lang.",
  "Autoscaling: triggered by vibes.",
  "Back to full. Unlike your calendar, this is good news.",
];

const EMPTY = [
  "The bowl is empty. This is not a failure state.",
  "All noodles accounted for.",
  "An empty bowl, a full evening.",
  "Nothing left to do. Excellent.",
  "Inbox zero, but for noodles.",
  "Ubos na. Refill if you like. Or don't.",
];

const QUIET = [
  "Not everything needs to be optimized.",
  "Some things are worth doing slowly.",
  "An ordinary evening can still be a good evening.",
  "A bowl of noodles doesn't need to become an empire.",
  "You don't have to turn everything into a side project.",
  "The rain doesn't need a roadmap.",
  "There is no measurable outcome required here.",
  "Perhaps doing nothing is enough for tonight.",
  "Some moments are better left uninterrupted.",
  "Enjoy something without making it useful.",
  "Steam doesn't hurry. It still gets there.",
  "You are allowed to just sit here.",
  "Nobody is waiting for this bowl to finish.",
  "Rest is not a deliverable. Take it anyway.",
  "The best part of the evening has no metrics.",
  "Warm things, slowly. That's the whole plan.",
  "Most of life is the broth, not the toppings.",
  "Tomorrow will still be there. So will the noodles.",
  "It's fine to be a little bit tired.",
  "There is no next step. This is the step.",
];

const UNHINGED = [
  "The egg has requested diplomatic immunity.",
  "The broth briefly achieved consciousness.",
  "A noodle has submitted its resignation.",
  "The soup is considering a career change.",
  "Your chopsticks have formed a coalition.",
  "We accidentally achieved artificial general broth.",
  "The universe is expanding. So is your bowl.",
  "The noodles have unionized. Their demands are reasonable.",
  "Somewhere, a mushroom is having an existential crisis.",
  "The broth has declined your calendar invitation.",
  "A noodle is attempting to become a ramen influencer.",
  "The spring onions are holding a stand-up. Nobody is blocked.",
  "The egg has been promoted to Principal Egg.",
  "This bowl has more uptime than most production systems.",
  "The steam is writing documentation nobody will read.",
  "The broth would like to be called 'consommé' at work.",
  "A noodle tried to fork itself. It is now two noodles. Allegedly.",
  "The bowl has achieved product-market fit with you specifically.",
  "The chopsticks are pair programming.",
  "The naruto is spinning up. It's always spinning up.",
  "One of the noodles is a senior noodle. You can tell.",
  "The broth is currently in a meeting with itself.",
  "Breaking: local noodle refuses to be optimised. More at eleven.",
  "The nori has strong opinions about tabs versus spaces.",
];

const FILIPINO = [
  "Bawal ang meeting dito.",
  "Kumain ka muna. Mamaya na yung production.",
  "Hindi lahat kailangan ng architecture diagram.",
  "Magpahinga ka rin. Hindi ka naman server.",
  "Walang deadline ang sabaw.",
  "Wala tayong action items dito.",
  "Kain lang nang kain. Walang standup bukas sa sabaw.",
  "Sabaw muna bago stress.",
  "Okay lang mapagod. Okay din magpahinga.",
  "Hindi kailangang laging productive. Minsan, busog lang.",
  "Mainit pa. Hipan mo muna.",
  "Ang noodles hindi nagtatanong kung tapos na ang ticket mo.",
];

const TOPPING: Record<Kind, string[]> = {
  egg: ["An egg. Jammy, as is tradition.", "The egg has entered the chat.", "Half an egg. The other half is in a better place.", "Egg added. Morale improved."],
  nori: ["Nori, standing at the back like it owns the place.", "A sheet of seaweed. It will be soggy soon, and at peace.", "Nori deployed. Crisp for approximately forty seconds."],
  negi: ["Spring onions. A little green, a little hope.", "Negi: the bowl's only vegetable stakeholder.", "Spring onions added. Technically a salad now."],
  chashu: ["Chashu. A slow, honest piece of pork.", "Chashu added. It took eight hours. Respect the process.", "The pork has arrived. Nobody rushed it."],
  naruto: ["Naruto. Spinning slowly, as all things should.", "A fish cake with a spiral. Hypnotic, mildly.", "The spiral is not a loading icon. Relax."],
  chili: ["Chili. Your evening has a little more ambition now.", "Spicy. A controlled amount of drama.", "Chili flakes deployed. Regret pending."],
  duck: ["A rubber duck. For debugging the broth.", "The duck has seen things. It says nothing.", "Rubber duck present. Explain your problem to it, or don't."],
};

const SURPRISE: Partial<Record<Moment, string[]>> = {
  "egg-eaten": ["The egg has left the building.", "Egg consumed. Diplomatic immunity revoked."],
  cat: ["A cat. It has no deadlines either.", "The cat is reviewing your bowl. Approved, probably.", "The cat came, saw, and did nothing. A role model.", "Pusa. Wala ring meeting."],
  duck: ["A duck has joined. Nobody invited it. Everybody's glad."],
  heart: ["One of the noodles is in a mood.", "That noodle is fond of you. Statistically."],
  endless: ["This noodle has no end. Like a sprint planning meeting.", "Still going. The noodle is longer than the backlog.", "Some noodles are infinite. You found one."],
  word: ["The steam said something. Don't read into it.", "The steam is trying to communicate. Probably about the weather."],
  forbidden: ["The broth has transcended. Please keep your arms inside the bowl.", "You stirred too long. The broth has seen beyond.", "Forbidden broth. Nobody approved this. Everybody's fine."],
  variety: ["Same bowl, different evening.", "The broth changed its mind. Allowed."],
};

/** How likely each moment is to say anything at all. */
const CHANCE: Partial<Record<Moment, number>> = { eat: 0.4, stir: 0.35, refill: 0.6, empty: 0.7, idle: 0.55, variety: 0.4 };

function key(text: string): string {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

function pool(moment: Moment, random: () => number): string[] {
  switch (moment) {
    case "eat":
      return random() < 0.2 ? UNHINGED : EAT;
    case "stir":
      return random() < 0.15 ? UNHINGED : STIR;
    case "refill":
      return REFILL;
    case "empty":
      return EMPTY;
    case "idle": {
      const r = random();
      return r < 0.42 ? QUIET : r < 0.78 ? UNHINGED : FILIPINO;
    }
    default:
      if (moment in TOPPING) return TOPPING[moment as Kind];
      return SURPRISE[moment] ?? QUIET;
  }
}

export interface Remarks {
  /** Something to say about this moment, or nothing (usually nothing). */
  about: (moment: Moment) => string | null;
  /** What has had its turn lately, as short codes. */
  heard: () => string[];
}

export function createRemarks(heard: readonly string[] = [], random: () => number = Math.random): Remarks {
  const recent = [...heard];
  return {
    about(moment) {
      if (random() > (CHANCE[moment] ?? 1)) return null;
      const lines = pool(moment, random);
      const fresh = lines.filter((line) => !recent.includes(key(line)));
      const from = fresh.length ? fresh : lines;
      const line = from[Math.floor(random() * from.length)];
      // forget the oldest once a pool has been used up, so it can come round again
      if (!fresh.length) {
        for (const l of lines) {
          const at = recent.indexOf(key(l));
          if (at >= 0) recent.splice(at, 1);
        }
      }
      recent.push(key(line));
      if (recent.length > 160) recent.splice(0, recent.length - 160);
      return line;
    },
    heard: () => recent.slice(-160),
  };
}

/** Every line, for checking. */
export const ALL = [EAT, STIR, REFILL, EMPTY, QUIET, UNHINGED, FILIPINO, ...Object.values(TOPPING), ...Object.values(SURPRISE)].flat();
