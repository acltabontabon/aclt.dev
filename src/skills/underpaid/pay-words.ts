/**
 * The pay in a sentence, wherever it stands in it: "am I underpaid at 45k as
 * a nurse", "nurse singapore S$4,500 a month". Kept apart from the rest of
 * the tool because the prompt reads questions before the tool has loaded.
 */
export interface PayWords {
  /** The amount as it was typed, its currency included: "₱80,000", "45k". */
  text: string;
  /** How often, when that was said. */
  per?: "month" | "year";
}

const AMOUNT = new RegExp(
  "(^|[\\s(])" +
    // the words that lead up to it go with it
    "(?:(?:at|on|with|of|for|is|earn|earning|make|making|get|getting|paid|and)\\s+(?:only\\s+|about\\s+|around\\s+)?)?" +
    "((?:(?:us|[sac])?\\$|[£¥₱]|(?:php|sgd|usd|gbp|aud|cad|jpy|p)(?=\\s?\\d))?\\s?(\\d{1,3}(?:,\\d{3})+|\\d+)(\\.\\d+)?\\s?([km]\\b)?(?:\\s?(?:php|pesos?|sgd|usd|gbp|aud|cad|jpy|yen)\\b)?)" +
    "(?:\\s*(?:\\/|per\\b|an?\\b)?\\s*(months?|mo|monthly|years?|yr|annum|annually|yearly)\\b)?" +
    "(?=$|[\\s,.?!;:)])",
  "gi",
);

/** The amount of pay in `text`, and the text without it. A year ("salary 2026") and a count ("5 years") aren't pay. */
export function payIn(text: string): { pay: PayWords | null; rest: string } {
  for (const m of text.matchAll(AMOUNT)) {
    const [whole, before, said, digits, , scale, often] = m;
    const value = Number(digits.replace(/,/g, "")) * (scale ? (/k/i.test(scale) ? 1e3 : 1e6) : 1);
    const marked = scale || often || /[^\d.,\s]/.test(said);
    if (value < 100 || (!marked && (value < 3000 || (value >= 1900 && value <= 2100)))) continue;
    const rest = `${text.slice(0, m.index)}${before} ${text.slice(m.index + whole.length)}`.replace(/\s+/g, " ").trim();
    return { pay: { text: said.trim(), ...(often && { per: /^mo/i.test(often) ? "month" : "year" }) }, rest };
  }
  return { pay: null, rest: text };
}
