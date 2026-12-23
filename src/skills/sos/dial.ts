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

/**
 * A number the way it is dialled by hand, on any phone in the country,
 * grouped to be read out: "0968 250 7956", "(02) 8887-1798". Sources write
 * the same number a dozen ways, some of which no mobile can dial (8887-1798
 * without its area code). For someone calling from abroad, the same with +63.
 * Short codes, and anything unusual, stay as written.
 */
export function dialable(written: string, abroad = false): string {
  const tel = telHref(written) ?? "";
  const mobile = /^tel:\+63(9\d{2})(\d{3})(\d{4})$/.exec(tel);
  if (mobile) return `${abroad ? "+63 " : "0"}${mobile.slice(1).join(" ")}`;
  const manila = /^tel:\+632(\d{4})(\d{4})$/.exec(tel);
  if (manila) return `${abroad ? "+63 2" : "(02)"} ${manila[1]}-${manila[2]}`;
  // elsewhere: a two-digit area code and seven digits
  const landline = /^tel:\+63([3-8]\d)(\d{3})(\d{4})$/.exec(tel);
  if (landline) return `${abroad ? `+63 ${landline[1]}` : `(0${landline[1]})`} ${landline[2]}-${landline[3]}`;
  return written;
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

