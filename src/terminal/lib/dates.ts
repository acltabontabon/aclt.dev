/**
 * Dates in words, spelled by hand. Pages are prerendered in Node and then
 * hydrated in the visitor's browser, so the text must come out the same in
 * both, and Intl's month names don't: Node writes "1 Sept 2026" where Safari
 * writes "1 Sep 2026", and a mismatch makes React throw the page away and
 * draw it again. All of these read the date's UTC fields: shift the date
 * first for another zone.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** "Sep" */
export const monthOf = (d: Date): string => MONTHS[d.getUTCMonth()];
/** "1 Sep" */
export const dayMonth = (d: Date): string => `${d.getUTCDate()} ${monthOf(d)}`;
/** "1 Sep 2026" */
export const dayMonthYear = (d: Date): string => `${dayMonth(d)} ${d.getUTCFullYear()}`;
/** "1 September 2026" */
export const longDate = (d: Date): string => `${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
/** "Tue 1 Sep" */
export const weekdayDayMonth = (d: Date): string => `${WEEKDAYS[d.getUTCDay()]} ${dayMonth(d)}`;
/** "Sep 1, 2026" (the Philippine order) */
export const monthDayYear = (d: Date): string => `${monthOf(d)} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
/** "Sep 2026" */
export const monthYear = (d: Date): string => `${monthOf(d)} ${d.getUTCFullYear()}`;
