import type { Area } from "./areas";

// Keep this eager glob behind a single dynamic import. The URL must be independent of location.
export const areas = import.meta.glob<Area>("./areas/*.json", { eager: true, import: "default" });
