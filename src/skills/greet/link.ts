/**
 * The two things the terminal needs to know about a greeting link before
 * anything greeting-related has loaded. Kept apart from payload.ts so the
 * homepage doesn't carry the greeting encoder or its phrase table.
 */

/** The longest fragment accepted. */
export const MAX_FRAGMENT = 6000;

/** Whether a URL fragment looks like a greeting at all (cheap, synchronous). */
export function looksLikeGreeting(fragment: string): boolean {
  return fragment.length <= MAX_FRAGMENT + Number(fragment.startsWith("#")) && /^#?\d+z?\.[A-Za-z0-9_-]{8,}$/.test(fragment);
}

/**
 * Where a greeting link's payload is: in the address bar when the link is
 * first opened, in this tab's history entry once the page has tidied the
 * address (Stage.tsx). Browser only.
 */
export function giftFragment(): string {
  const kept = (window.history.state as { gift?: unknown } | null)?.gift;
  return window.location.hash || (typeof kept === "string" ? `#${kept}` : "");
}
