import type { RegularId, Who } from "./types";

/** What the captions call each regular. Their looks are in Cast.tsx (`Guest`). */
export const REGULARS: Record<RegularId, string> = {
  astronaut: "the architect",
  senior: "the senior engineer",
  junior: "the junior developer",
  pm: "the product manager",
  maximalist: "the AI enthusiast",
  consultant: "the consultant",
  mystic: "the regular in the hat",
  quiet: "the quiet regular",
  nurse: "the nurse",
  rider: "the rider",
  tita: "tita",
  office: "the office worker",
  student: "the student",
  elder: "Mang Ramon",
  baker: "the baker",
  dad: "the father",
  kid: "his daughter",
  bea: "Bea",
  carlo: "Carlo",
  solo: "someone eating alone",
};

/** The name over a line of dialogue. Stage directions have none. */
export function speaker(who: Who | "passer" | "note"): string {
  switch (who) {
    case "chef":
      return "chef";
    case "you":
      return "you";
    case "cat":
      return "the cat";
    case "passer":
      return "someone passing";
    case "stage":
    case "note":
      return "";
    default:
      return REGULARS[who];
  }
}
