/**
 * Words the sender has changed keep the recipient's name as a mark instead of
 * letters, so correcting "Anna" to "Ana" afterwards reaches the letter as well
 * as the artwork. Whole words only, and only as the name is spelled.
 */
const MARK = "\uE000";
const literally = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function markName(text: string, name: string): string {
  const clean = name.trim();
  if (!clean) return text;
  return text.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${literally(clean)}(?![\\p{L}\\p{N}])`, "gu"), `$1${MARK}`);
}

export const fillName = (text: string, name: string): string => text.split(MARK).join(name.trim() || "you");
