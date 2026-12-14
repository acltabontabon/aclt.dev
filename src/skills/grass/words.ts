/**
 * What the meadow says, which is very little. Most moments say nothing; a
 * moment speaks once a visit at most, one line at a time, and never twice
 * in a row. The joke is mostly that any of this was built.
 */

export type Moment =
  | "arrive"
  | "brush"
  | "ripple"
  | "tree"
  | "cloud"
  | "pond"
  | "breeze"
  | "rain"
  | "morning"
  | "afternoon"
  | "golden"
  | "night"
  | "butterfly"
  | "still";

export const REMARKS: Record<Moment, string[]> = {
  arrive: [
    "Outdoor environment successfully emulated.",
    "Grass is now available in software.",
    "No Jira tickets detected.",
  ],
  brush: ["The grass does not need a framework.", "Grass touched. No achievement was unlocked."],
  ripple: ["Change propagated to every blade. No downtime.", "Nature does not have a staging environment."],
  tree: ["The tree has declined your meeting invitation.", "The tree is not taking feedback at this time."],
  cloud: ["Cloud dispersed. Nothing was stored in it.", "It was not that kind of cloud."],
  pond: ["Reflections are rendered at no extra cost.", "The pond has no merge conflicts."],
  breeze: ["Breeze generated locally. No servers were involved.", "Wind, made by hand."],
  rain: ["Rain, fully managed.", "It is raining. The grass considers this a feature."],
  morning: ["Visibility reduced. Nothing urgent to see anyway.", "The fog is a rendering choice."],
  afternoon: ["Productivity is currently unsupported.", "A warm afternoon with nothing scheduled in it."],
  golden: ["Golden hour. No deliverables. Disturbing.", "The sun is setting without a handover."],
  night: ["Uptime: since well before computers.", "The moon is on its own release schedule."],
  butterfly: ["Zero dependencies. Several butterflies.", "A butterfly has accepted your cursor."],
  still: ["Nothing is expected of you here.", "Still nothing to do. Working as intended."],
};

/** For the button that suggests the real thing, and what the meadow says when it is pressed. */
export const OUTSIDE = {
  button: "go touch the real thing",
  said: "Rendering paused. The outside version has better resolution.",
  stay: "stay a little longer",
  after: "It will still be here. So will the real one.",
};

/** The quiet a moment needs after another one spoke, in ms. */
export const COOLDOWN = 40_000;

/**
 * The line a moment would say, or null: once per moment per visit, and not
 * while the last line is still fresh. `pick` chooses among a moment's lines
 * (0–1), so the order differs from visit to visit without being random here.
 */
export function remarkFor(
  moment: Moment,
  said: ReadonlySet<Moment>,
  lastAt: number,
  now: number,
  pick: number,
): string | null {
  if (said.has(moment)) return null;
  if (now - lastAt < COOLDOWN) return null;
  const lines = REMARKS[moment];
  return lines[Math.floor(pick * lines.length) % lines.length];
}
