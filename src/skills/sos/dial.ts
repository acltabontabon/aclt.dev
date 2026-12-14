/**
 * Telephone numbers as the sources write them, and as a phone dials them.
 * Pure and tested.
 *
 * Short codes (911, 143, 1553) are dialled as they are. Anything else that
 * starts with a 0 is a domestic number: the link uses +63 instead, which
 * works from a Philippine SIM and from a roaming one alike.
 */

export function digits(text: string): string {
  return text.replace(/[^\d+]/g, "");
}

/** The tel: link for a number as written, or null if it isn't one a phone can dial. */
export function telHref(written: string): string | null {
  const d = digits(written);
  if (/^\+\d{7,15}$/.test(d)) return `tel:${d}`;
  // short codes: 911, 143, 1553, NLEX's 1-35000
  if (/^\d{3,6}$/.test(d)) return `tel:${d}`;
  if (/^0\d{9,10}$/.test(d)) return `tel:+63${d.slice(1)}`;
  if (/^63\d{9,10}$/.test(d)) return `tel:+${d}`;
  // a mobile written without its leading 0, as some LGU pages do: 968 250 7956
  if (/^9\d{9}$/.test(d)) return `tel:+63${d}`;
  // a short code behind an area code, dialled as written: Meralco's (02) 16211
  if (/^0\d{5,7}$/.test(d)) return `tel:${d}`;
  // eight digits with no area code: a Metro Manila landline, as LGU sites write them (only Metro Manila is listed this way)
  if (/^[2-9]\d{7}$/.test(d)) return `tel:+632${d}`;
  return null;
}

/** The sms: link for a number, with an optional body for the visitor to read before sending. */
export function smsHref(written: string, body?: string): string | null {
  const tel = telHref(written);
  if (!tel) return null;
  const number = tel.slice(4);
  // `?&body=` is understood by both iOS and Android messaging apps
  return body ? `sms:${number}?&body=${encodeURIComponent(body)}` : `sms:${number}`;
}

/** Two written numbers that dial the same place. */
export function sameNumber(a: string, b: string): boolean {
  const ta = telHref(a);
  return ta !== null && ta === telHref(b);
}

/**
 * Whether this browser is probably on a computer, where a tel: link opens
 * whatever calling app is set up, if any. A guess, used only to add a hint,
 * never to take the link away.
 */
export function probablyCannotCall(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
}
