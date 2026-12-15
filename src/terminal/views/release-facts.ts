import { dayMonthYear } from "../lib/dates";

/** "12 Dec 2026", the same on the server and in every browser (lib/dates.ts says why that takes spelling it out). */
export function day(iso: string): string {
  return dayMonthYear(new Date(iso));
}

export function ago(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
