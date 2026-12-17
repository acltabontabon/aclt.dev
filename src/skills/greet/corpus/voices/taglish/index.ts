import type { Voice } from "../../types";
import type { Tone } from "../../../payload";
import { VOICE as sincere } from "./sincere";
import { VOICE as spicy } from "./spicy";
import { VOICE as unhinged } from "./unhinged";
import { VOICE as wholesome } from "./wholesome";
import { VOICE as witty } from "./witty";

/** Each personality's own lines, in this language. */
export const VOICES: Record<Tone, Voice> = { wholesome, sincere, witty, unhinged, spicy };
