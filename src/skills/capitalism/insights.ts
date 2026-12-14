import { equivalents } from "./afford";
import { lastYear, periodLabel } from "./inflation";
import { count, percent, peso, pesoSay } from "./money";
import { hoursPerYear, payslip, ratesOf, workdaysPerYear, type Payslip, type Workweek } from "./pay";
import { COFFEE, DAY, LUNCH, RICE, type Price } from "./prices";
import type { Raise } from "./raise";
import type { Rules } from "./rules";
import { monthlyEquivalent, rateOn, type Region } from "./wages";
import type { Outcome, Year } from "./year";

/**
 * Unsolicited Financial Realities: things that follow from what the visitor
 * already typed, worked out, never generated. Each reality says whether it
 * stands on official data, on the visitor's own numbers, or on an
 * illustrative price this tool assumes. A reality that doesn't apply, or
 * would only restate the receipt, isn't offered.
 *
 * The list is a pure function of the inputs, in a fixed order of how much it
 * says, so nothing reshuffles while someone types.
 */

export interface Context {
  /** Gross known (a payslip), or only take-home. */
  slip: Payslip | null;
  takeHome: number;
  week: Workweek;
  rules: Rules;
  /** ISO date: today, for the few realities about the calendar. */
  today: string;
  region: Region | null;
  /** The year with its 13th month, when the gross is known. */
  year: Year | null;
  outcome: Outcome | null;
  raise: Raise | null;
}

export type Basis = "calculated" | "official" | "illustrative";

export interface Reality {
  id: string;
  /** How it's set: one big figure, a date, or a few equivalents. */
  kind: "figure" | "date" | "list";
  figure?: string;
  /** Under the figure, a few words: "working minutes". */
  unit?: string;
  text: string;
  rows?: [string, string][];
  basis: Basis;
  note?: string;
  weight: number;
}

const WAKING = 16 * 365;

function sayPrice(price: Price): string {
  return price.kind === "official" && price.source ? `${price.source.label.split(":")[0]}, ${price.source.period}` : "an illustrative price, not a measured one";
}

/** Counts working days from Jan 1 to the day the `days`-th working day ends. */
export function nthWorkday(year: number, days: number, week: Workweek): string {
  const whole = Math.max(1, Math.ceil(days - 1e-9));
  let seen = 0;
  for (let d = 0; d < 400; d++) {
    const date = new Date(Date.UTC(year, 0, 1 + d));
    const dow = date.getUTCDay();
    const working = dow !== 0 && (week.days === 6 || dow !== 6);
    if (working && ++seen === whole) return date.toISOString().slice(0, 10);
  }
  return `${year}-12-31`;
}

const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function dayLabel(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTH[m - 1]} ${d}`;
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

type Make = (c: Context) => Reality | null;

const MAKERS: Make[] = [
  // below the regional minimum: said first and plainly, because it may be worth acting on
  (c) => {
    if (!c.slip || !c.region) return null;
    const rate = rateOn(c.region, c.today);
    const monthly = monthlyEquivalent(rate.daily, workdaysPerYear(c.week));
    if (c.slip.gross >= monthly) return null;
    return {
      id: "below-minimum",
      kind: "figure",
      figure: peso(monthly, { cents: false }),
      unit: `${c.region.name} minimum, a month`,
      text: `That basic is under ${c.region.name}'s minimum wage for a full-time worker: ₱${rate.daily} a day (${rate.order}), about ${pesoSay(monthly)} a month at ${workdaysPerYear(c.week)} working days a year. Part-time, apprentices and some small businesses can differ; if none of that is you, it's worth asking DOLE.`,
      basis: "official",
      note: "NWPC, regional daily minimum wage rates",
      weight: 100,
    };
  },

  // the day the year's income tax is paid off, counting working days from January 1
  (c) => {
    if (!c.slip || !c.year || !(c.year.taxDue > 0)) return null;
    const daily = c.year.gross / workdaysPerYear(c.week);
    const days = c.year.taxDue / daily;
    const year = Number(c.today.slice(0, 4));
    return {
      id: "tax-freedom",
      kind: "date",
      figure: dayLabel(nthWorkday(year, days, c.week)),
      unit: "your tax freedom day",
      text: `The year's income tax takes the first ${count(days, 1)} working days to earn, counting from January 1. From then on you work for yourself, minus everything else.`,
      basis: "calculated",
      note: `the year's estimated tax, ${pesoSay(c.year.taxDue)}, over gross pay including the 13th month; weekends skipped, holidays not`,
      weight: 90,
    };
  },

  (c) => {
    const hours = hoursPerYear(c.week);
    const annual = c.slip ? (c.year?.gross ?? c.slip.gross * 12) : c.takeHome * 12;
    return {
      id: "existence",
      kind: "figure",
      figure: count(hours),
      unit: "hours a year",
      text: `traded for ${pesoSay(annual)}${c.slip ? "" : " take-home"}. That's ${percent(hours / WAKING, 0)} of your waking hours, at sixteen a day, or ${pesoSay(annual / hours)} per hour of consciousness.`,
      basis: "calculated",
      note: `${workdaysPerYear(c.week)} working days of ${c.week.hours} hours; commuting not included, which is generous`,
      weight: 80,
    };
  },

  (c) => {
    const hours = hoursPerYear(c.week);
    const hourly = ratesOf(c.slip?.gross ?? c.takeHome, c.week).hour;
    return {
      id: "meeting",
      kind: "figure",
      figure: percent(52 / hours),
      unit: "of your working year",
      text: `is one recurring one-hour weekly meeting. Fifty-two hours a year, about ${pesoSay(52 * hourly)} of your ${c.slip ? "salary" : "take-home"}. Per attendee. It could have been an email.`,
      basis: "calculated",
      weight: 75,
    };
  },

  (c) => {
    const minute = ratesOf(c.takeHome, c.week).minute;
    const minutes = COFFEE.amount / minute;
    const year = COFFEE.amount * workdaysPerYear(c.week);
    return {
      id: "coffee",
      kind: "figure",
      figure: minutes < 1 ? "< 1" : count(minutes, minutes < 10 ? 1 : 0),
      unit: "working minutes",
      text: `for ${COFFEE.thing}. One every working day comes to ${pesoSay(year)} a year: ${count(year / ratesOf(c.takeHome, c.week).day, 1)} working days of take-home, spent on being awake.`,
      basis: "illustrative",
      note: sayPrice(COFFEE),
      weight: 70,
    };
  },

  // the 13th month, a refund or a raise, turned into things
  (c) => {
    const extra =
      c.outcome?.kind === "refund"
        ? { amount: c.outcome.difference, what: "Your estimated refund" }
        : c.raise && c.raise.annual > 0
          ? { amount: c.raise.annual, what: "The raise, after tax, over a year" }
          : c.year && c.year.net13 > 0
            ? { amount: c.year.net13, what: "Your 13th month, after tax" }
            : null;
    if (!extra) return null;
    const rows: [string, string][] = equivalents(extra.amount, [LUNCH, DAY]).map((e) => [count(e.count), e.price.things]);
    const hours = extra.amount / ratesOf(c.takeHome, c.week).hour;
    rows.push([count(hours, hours < 10 ? 1 : 0), "working hours of take-home"]);
    rows.push([pesoSay(extra.amount / 12), "a month, spread over a year"]);
    return {
      id: "extra",
      kind: "list",
      figure: pesoSay(extra.amount),
      text: `${extra.what}, in other words:`,
      rows,
      basis: "illustrative",
      note: "lunches and days at round illustrative prices; equivalents, not a budget",
      weight: 68,
    };
  },

  (c) => {
    const y = lastYear();
    if (!y || y.rise <= 0) return null;
    const amount = c.slip?.gross ?? c.takeHome;
    return {
      id: "last-year",
      kind: "figure",
      figure: percent(y.rise),
      unit: "in twelve months",
      text: `is how much prices rose from ${periodLabel(y.from)} to ${periodLabel(y.to)}. The same ${pesoSay(amount)} now buys what ${pesoSay(amount / (1 + y.rise))} bought a year earlier. Inflation doesn't require your consent.`,
      basis: "official",
      note: "PSA consumer price index, all items, 2018=100",
      weight: 65,
    };
  },

  (c) => {
    const yearly = c.slip ? (c.year?.gross ?? c.slip.gross * 12) : c.takeHome * 12;
    if (!(yearly > 0)) return null;
    const months = 1_000_000 / (yearly / 12);
    const said = months < 1 ? `${count(months * 4.345, 1)} weeks` : months < 24 ? `${count(months, 1)} months` : `${count(months / 12, 1)} years`;
    return {
      id: "million",
      kind: "figure",
      figure: said,
      unit: "per million",
      text: `of ${c.slip ? "gross pay" : "take-home"} to earn your first ₱1,000,000${c.slip ? ", 13th month included" : ""}. To earn it, not to have it: keeping it is a separate and much longer project.`,
      basis: "calculated",
      weight: 60,
    };
  },

  (c) => {
    const minute = ratesOf(c.takeHome, c.week).minute;
    return {
      id: "minute",
      kind: "figure",
      figure: peso(minute),
      unit: "every working minute",
      text: `is what you keep while the clock runs. A fifteen-minute stand-up is ${pesoSay(minute * 15)} of your take-home; reading this sentence was about ${pesoSay(minute / 6)}.`,
      basis: "calculated",
      weight: 55,
    };
  },

  (c) => {
    if (!c.slip || !c.year) return null;
    const rate = c.slip.marginal;
    const average = c.year.taxable > 0 ? c.year.taxDue / c.year.taxable : 0;
    if (rate === 0)
      return {
        id: "marginal",
        kind: "figure",
        figure: "0%",
        unit: "income tax",
        text: "The first ₱250,000 of taxable pay a year is exempt, and yours stays under it. The contributions still find you.",
        basis: "official",
        note: "NIRC Sec. 24(A)(2) as amended by RA 10963",
        weight: 50,
      };
    return {
      id: "marginal",
      kind: "figure",
      figure: percent(rate, 0),
      unit: "on your next peso",
      text: `but only ${percent(average)} of your taxable pay overall: brackets tax each slice at its own rate, so a raise never makes you poorer. People who say otherwise are wrong at parties.`,
      basis: "official",
      note: "NIRC Sec. 24(A)(2) as amended by RA 10963; the monthly withholding table",
      weight: 50,
    };
  },

  (c) => {
    if (!c.slip) return null;
    const [y, m, d] = c.today.split("-").map(Number);
    if (m !== 12 || d > 24) return null;
    const left = daysBetween(c.today, `${y}-12-24`);
    return {
      id: "deadline",
      kind: "figure",
      figure: left === 0 ? "today" : `${left} day${left === 1 ? "" : "s"}`,
      unit: "until December 24",
      text: "the day the law expects the 13th month to have been paid, at the latest. Employers may pay it earlier, in halves, or with an apology.",
      basis: "official",
      note: "PD 851 and its implementing rules",
      weight: left <= 10 ? 85 : 48,
    };
  },

  (c) => {
    if (!c.slip || c.slip.gross < 35_000) return null;
    const share = c.slip.contributions / c.slip.gross;
    const modest = 20_000;
    const at = c.slip.gross >= 100_000 ? "₱100,000, PhilHealth stops too" : "₱100,000, PhilHealth will stop as well";
    return {
      id: "ceilings",
      kind: "figure",
      figure: percent(share),
      unit: "of gross to contributions",
      text: `Past ₱35,000 of pay SSS stops counting; past ${at}. On ₱${count(modest)} they'd take about ${percent(payslip(modest, c.rules).contributions / modest)}. Only the tax keeps up with you.`,
      basis: "official",
      note: "SSS, PhilHealth and Pag-IBIG ceilings",
      weight: 45,
    };
  },

  (c) => ({
    id: "daily",
    kind: "figure",
    figure: peso(c.takeHome * 12 / 365, { cents: false }),
    unit: "per calendar day",
    text: "is your take-home spread over every day of the year, weekends and rent included. Rent, mostly.",
    basis: "calculated",
    weight: 40,
  }),

  (c) => {
    if (!c.slip || !c.region) return null;
    const rate = rateOn(c.region, c.today);
    const monthly = monthlyEquivalent(rate.daily, workdaysPerYear(c.week));
    const ratio = c.slip.gross / monthly;
    if (ratio < 1) return null;
    return {
      id: "minimum",
      kind: "figure",
      figure: `${count(ratio, 1)}×`,
      unit: `${c.region.name} minimum wage`,
      text: `₱${rate.daily} a day under ${rate.order}, about ${pesoSay(monthly)} a month at ${workdaysPerYear(c.week)} working days, gross to gross. ${ratio < 1.5 ? "Close enough to hear it breathing." : ratio < 4 ? "Above it, which says more about the minimum than about you." : "Comfortably clear of it, for now."}`,
      basis: "official",
      note: "NWPC, regional daily minimum wage rates, non-agriculture",
      weight: 38,
    };
  },

  (c) => {
    if (!c.year || !(c.year.net13 > 0) || !RICE.source) return null;
    const kilos = c.year.net13 / RICE.amount;
    return {
      id: "rice",
      kind: "figure",
      figure: count(kilos),
      unit: "kilos of rice",
      text: `is your 13th month after tax, at ₱${RICE.amount} a kilo of well-milled rice, the national average in ${RICE.source.period}. Carbohydrates: the original store of value.`,
      basis: "official",
      note: "PSA retail prices of cereals",
      weight: 35,
    };
  },
];

/** Every reality that applies, strongest first. */
export function realities(c: Context): Reality[] {
  const out: Reality[] = [];
  const seen = new Set<string>();
  for (const make of MAKERS) {
    const r = make(c);
    if (!r || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out.sort((a, b) => b.weight - a.weight);
}

/** The ones on show: `n` from position `offset`, wrapping. */
export function window<T>(list: readonly T[], offset: number, n: number): T[] {
  if (list.length === 0) return [];
  const shown: T[] = [];
  for (let i = 0; i < Math.min(n, list.length); i++) shown.push(list[(offset + i) % list.length]);
  return shown;
}
