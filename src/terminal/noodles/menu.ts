import type { DishId } from "./types";

export type Topping = "egg" | "chashu" | "nori" | "naruto" | "scallion" | "menma" | "chili" | "corn" | "pillars" | "tower" | "stars";

export interface Dish {
  id: DishId;
  name: string;
  /** The line under it on the handwritten menu. */
  note: string;
  /** Nothing here costs money. */
  price: string;
  vessel: "bowl" | "cup";
  broth: string;
  /** The darker rim of the broth, where it meets the bowl. */
  deep: string;
  noodle: string;
  /** Steam colour as "r g b". */
  steam: string;
  toppings: Topping[];
  /** Noodles that refuse to curl. */
  straight?: boolean;
  /** Arrives a piece at a time. */
  late?: boolean;
  /** Not printed on the menu. */
  secret?: boolean;
}

/** How many mouthfuls a bowl holds. */
export const BITES = 5;

export const MENU: Dish[] = [
  {
    id: "classic",
    name: "Classic Midnight Ramen",
    note: "The honest bowl. Has never been refactored.",
    price: "free",
    vessel: "bowl",
    broth: "#c98634",
    deep: "#8f5520",
    noodle: "#f1d58c",
    steam: "255 244 226",
    toppings: ["nori", "menma", "egg", "chashu", "naruto", "scallion"],
  },
  {
    id: "instant",
    name: "Instant Regret",
    note: "Three minutes. No notes.",
    price: "3 min",
    vessel: "cup",
    broth: "#d9a441",
    deep: "#a87a2a",
    noodle: "#f6de78",
    steam: "255 250 235",
    toppings: ["corn", "scallion"],
  },
  {
    id: "aldente",
    name: "Al Dente Architecture",
    note: "Load-bearing nori. Suspiciously straight noodles.",
    price: "1 diagram",
    vessel: "bowl",
    broth: "#dcb866",
    deep: "#a8853c",
    noodle: "#f5e2a4",
    steam: "250 246 232",
    toppings: ["pillars", "egg", "scallion"],
    straight: true,
  },
  {
    id: "debt",
    name: "Slow-Cooked Technical Debt",
    note: "Simmering since an earlier decision.",
    price: "pay later",
    vessel: "bowl",
    broth: "#4a2c17",
    deep: "#2a180c",
    noodle: "#d9b871",
    steam: "226 212 196",
    toppings: ["menma", "tower", "scallion"],
  },
  {
    id: "incident",
    name: "Extra Spicy Production Incident",
    note: "Severity one. Deliciousness one.",
    price: "your Friday",
    vessel: "bowl",
    broth: "#c4391f",
    deep: "#86200f",
    noodle: "#f3cf86",
    steam: "255 208 190",
    toppings: ["nori", "egg", "chashu", "chili", "scallion"],
  },
  {
    id: "eventual",
    name: "Eventually Consistent Broth",
    note: "Everything arrives. In some order.",
    price: "eventually",
    vessel: "bowl",
    broth: "#c98634",
    deep: "#8f5520",
    noodle: "#f1d58c",
    steam: "255 244 226",
    toppings: ["nori", "menma", "egg", "chashu", "naruto", "scallion"],
    late: true,
  },
  {
    id: "forbidden",
    name: "Forbidden Broth",
    note: "Not for sale.",
    price: "—",
    vessel: "bowl",
    broth: "#231556",
    deep: "#0f0830",
    noodle: "#d9ccff",
    steam: "196 178 255",
    toppings: ["stars", "egg"],
    secret: true,
  },
];

export const dish = (id: DishId): Dish => MENU.find((d) => d.id === id) ?? MENU[0];
