import { cleanInputs, STORE_KEY as CAPITALISM_KEY } from "../capitalism/state";
import { MAX_AMOUNT_LENGTH, parseAmount } from "../capitalism/money";
import { grossFor } from "../capitalism/pay";
import { rulesOn } from "../capitalism/rules";
import { isRecord } from "../lib/storage";
import { isMarket, marketInfo, type MarketId } from "./data";

/**
 * What /underpaid remembers and what it borrows. An explicit save keeps only the
 * current salary, its units, occupation and market in act.underpaid.
 * /capitalism's salary is read, never written: it is a Philippine monthly
 * basic (or a take-home, which is never passed off as gross).
 */

export const STORE_KEY = "act.underpaid";

export interface Stored {
  occupation: string;
  market: MarketId | null;
  per: "month" | "year" | null;
  /** Original unit when viewing a conversion, to avoid saving rounded pay. */
  enteredPer?: Period;
  /** Only when `remember`. */
  amount: string;
  remember: boolean;
}

export const EMPTY: Stored = { occupation: "", market: null, per: null, amount: "", remember: false };

export function cleanStored(raw: unknown): Stored | undefined {
  if (!isRecord(raw)) return undefined;
  const remember = raw.remember === true;
  const enteredPer = raw.enteredPer === "year" || raw.enteredPer === "month" ? raw.enteredPer : undefined;
  const per = raw.per === "month" || raw.per === "year" ? raw.per : null;
  const text = remember && isMarket(raw.market) && typeof raw.amount === "string" && raw.amount.length <= 32 ? raw.amount : "";
  const parsed = readAmount(text, enteredPer ?? per ?? "month", isMarket(raw.market) ? raw.market : undefined);
  const amount = parsed.kind === "ok" && parsed.value > 0 ? text : "";
  return {
    occupation: typeof raw.occupation === "string" && /^[a-z0-9-]{1,40}$/.test(raw.occupation) ? raw.occupation : "",
    market: isMarket(raw.market) ? raw.market : null,
    per,
    ...(enteredPer && amount ? { enteredPer } : {}),
    amount,
    remember: remember && amount !== "",
  };
}

/** What gets written: never an amount unless asked to remember it. */
export function toStore(s: Stored): Stored {
  return s.remember && s.amount ? s : { ...s, amount: "", remember: false };
}

export type Borrowed = { kind: "gross"; amount: number } | { kind: "net"; amount: number; gross: number | null };

/**
 * /capitalism's remembered salary, if there is one that reads: a gross
 * monthly basic as it is, a take-home with /capitalism's own estimate of the
 * gross beside it (offered, never applied unasked).
 */
export function borrow(raw: unknown, today: string): Borrowed | null {
  if (!isRecord(raw) || (raw.mode !== "net" && raw.mode !== "gross")) return null;
  const inputs = cleanInputs(raw);
  if (!inputs) return null;
  const parsed = parseAmount(inputs.amount);
  if (parsed.kind !== "ok" || !(parsed.value > 0)) return null;
  if (inputs.mode === "gross") return { kind: "gross", amount: parsed.value };
  const gross = grossFor(parsed.value, rulesOn(today));
  return { kind: "net", amount: parsed.value, gross };
}

export { CAPITALISM_KEY };

/** Time zones that say which market someone is most likely in. Only the browser's own setting; nothing is looked up. */
const ZONES: [RegExp, MarketId][] = [
  [/^Asia\/Manila$/, "PH"],
  [/^Asia\/Singapore$/, "SG"],
  [/^Asia\/Tokyo$/, "JP"],
  [/^(Australia\/|Antarctica\/Macquarie)/, "AU"],
  [/^Europe\/(London|Belfast)$/, "GB"],
  [
    /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Moncton|Whitehorse|Yellowknife|Iqaluit|Glace_Bay|Goose_Bay|Dawson_Creek|Rankin_Inlet)$/,
    "CA",
  ],
  [
    /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+|Juneau|Sitka|Nome|Menominee)|Pacific\/Honolulu)$/,
    "US",
  ],
];

/**
 * The market to start in when the visitor hasn't chosen one: Philippine
 * tools already used on this device say the Philippines; otherwise the
 * browser's time zone, when it clearly belongs to one of the markets;
 * otherwise the Philippines.
 */
export function guessMarket(hints: { capitalism: boolean; sos: boolean; timeZone: string | undefined }): MarketId {
  if (hints.capitalism || hints.sos) return "PH";
  for (const [zone, market] of ZONES) if (hints.timeZone && zone.test(hints.timeZone)) return market;
  return "PH";
}

/**
 * An amount as typed in any of the markets' currencies: their signs and
 * codes are dropped first, then it reads like /capitalism's (separators,
 * k and m, never a guess).
 */
export type Period = "month" | "year";

export function readAmount(text: string, per: Period = "month", market?: MarketId): ReturnType<typeof parseAmount> {
  if (text.length > MAX_AMOUNT_LENGTH) return parseAmount(text, per);
  const raw = text.trim();
  if (!raw) return { kind: "empty" };
  // Check BOTH ends before stripping labels. The peso parser also accepts
  // “P” and “pesos”, which must never turn a peso amount into dollars.
  const prefix = /^(?:[sac]\$|us\$|\$|£|¥|₱|php|sgd|usd|gbp|aud|cad|jpy|yen|p)/i.exec(raw)?.[0] ?? "";
  const rest = raw.slice(prefix.length).trim();
  const suffix = /(?:php|sgd|usd|gbp|aud|cad|jpy|yen|pesos?)$/i.exec(rest)?.[0] ?? "";
  const digits = rest.slice(0, rest.length - suffix.length).trim();
  if (market) {
    const { currency, sign } = marketInfo(market);
    const accepts = (token: string) =>
      !token || token === currency || token === sign || (token === "$" && sign.endsWith("$")) ||
      (token === "US$" && currency === "USD") || (token === "YEN" && currency === "JPY") ||
      (currency === "PHP" && /^(?:P|PESOS?)$/.test(token));
    if (!accepts(prefix.toUpperCase()) || !accepts(suffix.toUpperCase()))
      return { kind: "invalid", reason: "Enter pay in " + currency + " or change your country." };
  }
  if (!digits || /[₱p]/i.test(digits)) return { kind: "invalid", reason: "Enter one amount in the selected currency." };
  return parseAmount(digits, per);
}
