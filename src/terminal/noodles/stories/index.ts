import type { Scenario } from "../types";
import { BARKADA } from "./barkada";
import { CRAFT } from "./craft";
import { EXAMPLE } from "./example";
import { KITCHEN } from "./kitchen";
import { LIFE } from "./life";
import { SCENES } from "./scenes";
import { WORK } from "./work";

/**
 * Every conversation, scene and kitchen dilemma in the shop. Adding a story
 * is adding it to one of these files (shapes in ../types.ts, rules in
 * ../talk.ts `check`, enforced by stories.test.ts).
 */
export const STORIES: readonly Scenario[] = [...EXAMPLE, ...WORK, ...CRAFT, ...LIFE, ...BARKADA, ...SCENES, ...KITCHEN];
