import { hash, rng } from "@/terminal/lib/seed";
import { isLeapYear } from "../lib/days";
import { lastYear, periodLabel, shortPeriod, type Growth } from "./inflation";
import { count, percent, peso, pesoSay, share } from "./money";
import { grossFor, hoursPerYear, payslip, ratesOf, workdaysPerYear, type Payslip, type Workweek } from "./pay";
import { RICE } from "./prices";
import type { Raise } from "./raise";
import type { Rules } from "./rules";
import { monthlyEquivalent, rateOn, type Region } from "./wages";
import { clock } from "./workday";
import type { Outcome, Year } from "./year";

/**
 * Unsolicited Financial Realities: things that follow from what the visitor
 * already typed, worked out, never generated. Each one is set the same way,
 * so it can be read cold: a figure, a few plain words saying what the figure
 * is, one complete sentence saying what it means, and then, apart from the
 * facts, a line that is allowed to be unhinged. Each says what it stands on
 * (official data or the visitor's own numbers) and how it was worked out, and points at the lens that
 * shows it. A reality that doesn't apply isn't offered.
 *
 * A visit seed varies the phrasing and order without changing the math.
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
  /** The year with its 13th month (and any after it), when the gross is known. */
  year: Year | null;
  outcome: Outcome | null;
  raise: Raise | null;
  /** A price typed in, and whether it comes every month. */
  price?: { amount: number; recurring: boolean } | null;
  /** An old salary against today's, when one was typed. */
  growth?: (Growth & { old: number; now: number }) | null;
  /** The block's seed: which joke each reality tells. Never changes a number. */
  seed?: number;
}

type Basis = "calculated" | "official";

/** The lens that shows a reality in full. */
export type See = "receipt" | "time" | "year" | "inflation" | "price" | "raise";

export interface Reality {
  id: string;
  /** How it's set: one big figure, a date, or a few equivalents. */
  kind: "figure" | "date" | "list";
  figure: string;
  /** Under the figure, what it is, in plain words: "your tax freedom day". */
  unit?: string;
  /** What it means: one or two complete sentences, facts only. */
  text: string;
  /** The line that's allowed to be unhinged, kept apart from the facts. */
  quip?: string;
  rows?: [string, string][];
  basis: Basis;
  /** How it was worked out, briefly. */
  note?: string;
  see?: See;
  weight: number;
  /** What the figure looks like, when it has a shape: drawn beside the words by Realities.tsx. */
  picture?: Picture;
}

/**
 * A reality's picture, as data. Each kind is a different shape on purpose:
 * the working year as a grid of weekdays, a month's working days as a strip,
 * the week as its days' hours, waking hours as a ring, ₱100 as a hundred
 * pesos, and two amounts side by side.
 */
export type Picture =
  | { type: "year"; taken: number; days: number; perWeek: number }
  | { type: "month"; taken: number; of: number }
  | { type: "week"; hours: number; perDay: number; days: number }
  | { type: "waking"; share: number }
  | { type: "hundred"; kept: number }
  | { type: "versus"; was: number; now: number; wasLabel: string; nowLabel: string }
  | { type: "stairs"; rates: number[]; at: number; effective: number }
  | { type: "sacks"; kilos: number }
  | { type: "meetings"; weeks: number; hours: number };

const calendarDays = (c: Context) => isLeapYear(Number(c.today.slice(0, 4))) ? 366 : 365;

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
const WEEKDAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function dayLabel(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTH[m - 1]} ${d}`;
}

/** A stretch of working time in the words people use for it: "about a working afternoon". */
export function relatable(hours: number, perDay: number, daysPerWeek: Workweek["days"] = 5): string {
  const some = (n: string, unit: string) => `${n} working ${unit}${n === "1" ? "" : "s"}`;
  if (hours < 0.75) return some(count(Math.max(1, Math.round(hours * 60))), "minute");
  if (hours < 2.5) return some(count(hours, 1), "hour");
  if (hours <= perDay * 0.6) return "about a working afternoon";
  if (hours < perDay * 1.5) return "about a working day";
  const days = hours / perDay;
  // a week only when it's near enough to one: a week and a half is not "a week"
  if (days < daysPerWeek * 0.9) return `about ${count(days, 1)} working days`;
  if (days < daysPerWeek * 1.2) return "about a working week";
  if (days < 60) return `about ${count(days / daysPerWeek, 1)} working weeks`;
  return `about ${count(days * 12 / workdaysPerYear({ days: daysPerWeek, hours: perDay }), 1)} working months`;
}

/** "₱18.4 million", "₱945,000": a big amount, said the way people say it. */
function big(value: number): string {
  return value >= 1_000_000 ? `₱${count(value / 1_000_000, 1)} million` : peso(Math.round(value / 1000) * 1000, { cents: false });
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Round take-home amounts people aim at, for "what would it take". */
const MILESTONES = [20_000, 25_000, 30_000, 40_000, 50_000, 60_000, 75_000, 100_000, 150_000, 200_000, 300_000, 500_000, 1_000_000];

type Make = (c: Context, joke: (lines: readonly string[]) => string) => Reality | null;

const MAKERS: Make[] = [
  // what was just typed comes first: an old salary against prices
  (c, joke) => {
    const g = c.growth;
    if (!g || Math.abs(g.real) <= 0.0005) return null;
    const up = g.real > 0.0005;
    return {
      id: "kept-up",
      kind: "figure",
      figure: peso(g.oldInToday, { cents: false }),
      unit: `today matches your ${shortPeriod(g.from)} pay`,
      text: `${pesoSay(g.old)} in ${periodLabel(g.from)} bought what ${pesoSay(g.oldInToday)} buys now. You're on ${pesoSay(g.now)}, so your pay buys ${percent(Math.abs(g.real))} ${up ? "more" : "less"} than it did then.`,
      quip: up
        ? joke(["A little more room in the same basket.", "An actual raise. Rare. Possibly endangered.", "You outran inflation. Don't tell it; it gets competitive."])
        : joke(["Inflation does not care about your performance review.", "The price tags have been busy."]),
      basis: "official",
      note: `PSA consumer price index, ${shortPeriod(g.from)} against ${shortPeriod(g.to)}; both salaries are yours`,
      see: "inflation",
      weight: 96,
      picture: { type: "versus", was: g.oldInToday, now: g.now, wasLabel: `${shortPeriod(g.from)} pay, in today's prices`, nowLabel: "your pay now" },
    };
  },

  (c, joke) => {
    const r = c.raise;
    if (!r || !(r.takeHome > 0) || r.gross <= 0 || r.kept > 1) return null;
    const perDay = (r.takeHome * 12) / workdaysPerYear(c.week);
    return {
      id: "raise-day",
      kind: "figure",
      figure: peso(perDay, { cents: perDay < 100, sign: true }),
      unit: "more per working day, after deductions",
      text: `The new salary adds ${pesoSay(r.gross)} a month on paper and ${pesoSay(r.takeHome)} in hand: ${pesoSay(perDay)} more for every working day. Of each extra ₱100, ₱${count(r.kept * 100)} reaches you.`,
      quip: joke(["The advertised raise and the one you receive are having different conversations.", "More responsibilities. Marginally more ramen.", "The government also got a raise. It didn't even interview."]),
      basis: "calculated",
      note: "both salaries through the same payslip",
      see: "raise",
      weight: 95,
      picture: { type: "hundred", kept: Math.round(r.kept * 100) },
    };
  },

  (c, joke) => {
    const p = c.price;
    if (!p || !(p.amount > 0) || !(c.takeHome > 0)) return null;
    const hourly = ratesOf(c.takeHome, c.week).hour;
    if (p.recurring) {
      const hours = (p.amount * 12) / hourly;
      return {
        id: "subscription",
        kind: "figure",
        figure: count(hours, hours < 10 ? 1 : 0),
        unit: "working hours a year, for one subscription",
        text: `${pesoSay(p.amount)} a month is ${pesoSay(p.amount * 12)} a year. At your take-home that's ${count(hours, 1)} working hours, ${relatable(hours, c.week.hours, c.week.days)}, every year.`,
        quip: joke(["It has been quietly consuming a working afternoon. Possibly several.", "Small monthly amounts are how big yearly amounts stay out of sight.", "You don't pay for it. Future you does, one renewal at a time."]),
        basis: "calculated",
        note: "the price × 12, over your take-home per working hour",
        see: "price",
        weight: 94,
      };
    }
    const hours = p.amount / hourly;
    return {
      id: "purchase",
      kind: "figure",
      figure: count(hours, hours < 10 ? 1 : 0),
      unit: "working hours, for one purchase",
      text: `${pesoSay(p.amount)} takes ${count(hours, 1)} working hours to earn at your take-home: ${relatable(hours, c.week.hours, c.week.days)}.`,
      quip:
        hours < c.week.hours
          ? joke(["Less than a day of your life. Go on.", "A rounding error in your week. Capitalism appreciates your enthusiasm."])
          : joke(["You are about to convert a measurable part of your finite existence into a thing.", "Whether it was worth it is between you and the thing.", "Was it worth all those stand-ups?"]),
      basis: "calculated",
      note: "the price over your take-home per working hour",
      see: "price",
      weight: 93,
    };
  },

  // below the regional minimum: said first and plainly, because it may be worth acting on; no joke
  (c) => {
    if (!c.slip || !c.region) return null;
    const rate = rateOn(c.region, c.today);
    const monthly = monthlyEquivalent(rate.daily, workdaysPerYear(c.week));
    if (c.slip.gross >= monthly) return null;
    return {
      id: "below-minimum",
      kind: "figure",
      figure: peso(monthly, { cents: false }),
      unit: `${c.region.name}'s non-agricultural benchmark, monthly`,
      text: `${pesoSay(c.slip.gross)} is below this comparison for ${c.region.name}: ₱${rate.daily} a day under ${rate.order}, about ${pesoSay(monthly)} a month. Part-time work, apprentices and some small businesses can differ; if none of that is you, it's worth asking DOLE.`,
      basis: "official",
      note: `highest non-agricultural rate in this NWPC snapshot, not an eligibility check · the daily rate × ${workdaysPerYear(c.week)} working days ÷ 12`,
      weight: 100,
    };
  },

  // the day the year's income tax is paid off, counting working days from January 1
  (c, joke) => {
    if (!c.slip || !c.year || c.year.monthsWorked < 12 || c.year.unpaid || c.year.ownTax !== c.year.taxDue || !(c.year.taxDue > 0)) return null;
    const daily = c.year.gross / workdaysPerYear(c.week);
    const days = c.year.taxDue / daily;
    const year = Number(c.today.slice(0, 4));
    const date = dayLabel(nthWorkday(year, days, c.week));
    return {
      id: "tax-freedom",
      kind: "date",
      figure: date,
      unit: "your tax freedom day",
      text: `Everything you earn from January 1 to ${date} goes to the year's income tax: the first ${count(days, 1)} working days.`,
      quip: joke(["After that you work for yourself. Minus everything else.", "The BIR eats first. You get the leftovers.", "Every year, a few weeks of your life are a donation you didn't choose."]),
      basis: "calculated",
      note: `the year's estimated tax, ${pesoSay(c.year.taxDue)}, over a day's gross pay, extra months included · ${c.week.days === 6 ? "Sundays" : "weekends"} skipped, holidays counted`,
      see: "year",
      weight: 90,
      picture: { type: "year", taken: days, days: workdaysPerYear(c.week), perWeek: c.week.days },
    };
  },

  (c, joke) => {
    if (!c.slip || !(c.slip.gross > 0)) return null;
    const taken = c.slip.tax + c.slip.contributions;
    if (!(taken > 0)) return null;
    const perMonth = workdaysPerYear(c.week) / 12;
    const days = (taken / c.slip.gross) * perMonth;
    return {
      id: "subtraction",
      kind: "figure",
      figure: count(days, 1),
      unit: "working days a month, worked for the deductions",
      text: `Tax, SSS, PhilHealth and Pag-IBIG take ${pesoSay(taken)} a month, ${share(taken / c.slip.gross)} of your gross: the pay for ${count(days, 1)} of ${count(perMonth, 2)} working days.`,
      quip: joke(["A significant portion of your existence has been allocated elsewhere.", "Government-Sponsored Subtraction: now billed monthly.", "You have several employers. Only one of them sends a payslip."]),
      basis: "calculated",
      note: `${workdaysPerYear(c.week)} working days a year, ÷ 12`,
      see: "receipt",
      weight: 85,
      picture: { type: "month", taken: days, of: perMonth },
    };
  },

  // the week's deductions, worked first thing on Monday
  (c, joke) => {
    if (!c.slip || !(c.slip.gross > 0)) return null;
    const taken = (c.slip.tax + c.slip.contributions) / c.slip.gross;
    if (!(taken > 0)) return null;
    const hours = taken * c.week.days * c.week.hours;
    const whole = Math.floor(hours / c.week.hours);
    const until = clock(9 * 60 + (hours - whole * c.week.hours) * 60);
    const days = WEEKDAY.slice(0, whole);
    const said = whole === 0 ? `Monday from 9:00 until ${until}` : `all of ${days.join(" and ")}, then ${WEEKDAY[whole]} until ${until}`;
    return {
      id: "monday",
      kind: "date",
      figure: whole === 0 ? until : `${WEEKDAY[whole].slice(0, 3)} ${until}`,
      unit: whole === 0 ? "on Monday, when you start working for yourself" : `on ${WEEKDAY[whole]}, when you start working for yourself`,
      text: `The deductions take ${count(hours, 1)} working hours of pay a week. Worked first: ${said}.`,
      quip: joke(["Mondays were already like this. Now it's documented.", "The rest of the week is yours. Mostly.", "Monday morning: a public service."]),
      basis: "calculated",
      note: `a ${c.week.days}-day week of ${c.week.hours} hours from 9:00, no lunch counted`,
      see: "time",
      weight: 82,
      picture: { type: "week", hours, perDay: c.week.hours, days: c.week.days },
    };
  },

  (c, joke) => {
    const hours = hoursPerYear(c.week);
    if (c.slip && (!c.year || c.year.monthsWorked < 12 || c.year.unpaid)) return null;
    const annual = c.slip ? (c.year?.gross ?? c.slip.gross * 12) : c.takeHome * 12;
    return {
      id: "existence",
      kind: "figure",
      figure: count(hours),
      unit: "hours a year at work",
      text: `You work about ${count(hours)} hours a year for ${pesoSay(annual)}${c.slip ? " gross, extra months included" : " of take-home"}: ${pesoSay(annual / hours)} an hour. That's ${percent(hours / (16 * calendarDays(c)), 0)} of your waking hours, at sixteen a day.`,
      quip: joke(["Your consciousness has been successfully monetized.", "Commuting not included, which is generous of us.", "The rest of your waking hours are unpaid, but at least they're yours."]),
      basis: "calculated",
      note: `${workdaysPerYear(c.week)} working days of ${c.week.hours} hours`,
      see: "time",
      weight: 80,
      picture: { type: "waking", share: hours / (16 * calendarDays(c)) },
    };
  },

  (c, joke) => {
    const hours = hoursPerYear(c.week);
    const hourly = ratesOf(c.slip?.gross ?? c.takeHome, c.week).hour;
    return {
      id: "meeting",
      kind: "figure",
      figure: percent(52 / hours),
      unit: "of your working year, for one weekly meeting",
      text: `A one-hour meeting every week adds up to 52 hours a year: ${percent(52 / hours)} of your working time and about ${pesoSay(52 * hourly)} of your ${c.slip ? "salary" : "take-home"}. That's you alone; multiply by everyone in the room.`,
      quip: joke(["It could have been an email.", "Recurring meetings: the other subscription.", "Somewhere, a calendar invite is quietly invoicing you."]),
      basis: "calculated",
      note: `your ${c.slip ? "salary's" : "take-home's"} hourly rate × 52`,
      see: "time",
      weight: 75,
      picture: { type: "meetings", weeks: 52, hours: Math.round(hours / 52) },
    };
  },

  (c, joke) => {
    if (!c.raise || c.raise.takeHome <= 0 || !c.price?.recurring || c.price.amount <= 0) return null;
    const left = c.raise.takeHome - c.price.amount;
    return {
      id: "renewal",
      kind: "figure",
      figure: peso(Math.abs(left)),
      unit: left >= 0 ? "of the monthly raise left after renewal" : "beyond the monthly raise",
      text: `The offer adds ${peso(c.raise.takeHome)} in monthly take-home. The recurring price you entered is ${peso(c.price.amount)}.`,
      quip: joke(["The subscription would like a seat at your performance review.", "Twelve renewals. One performance review."]),
      basis: "calculated",
      note: "change in monthly take-home compared with one payment",
      see: "price",
      weight: 97,
    };
  },

  // the 13th month (and the rest), a refund or a raise, turned into things
  (c, joke) => {
    const extra =
      c.outcome?.kind === "refund"
        ? { amount: c.outcome.difference, what: "Your estimated refund", see: "year" as const, quip: ["Congratulations. You've won your own money.", "A refund: the government returning what it borrowed, interest-free."] }
        : c.raise && c.raise.annual > 0
          ? { amount: c.raise.annual, what: "A year of regular take-home increases", see: "raise" as const, quip: ["Not life-changing. Lunch-changing, though."] }
          : c.year && c.year.netBenefits > 0
            ? {
                amount: c.year.netBenefits,
                what: !c.year.thirteenth ? "Your extra pay after tax" : c.year.pay > 13 || c.year.otherBenefits > 0 ? "The total of your 13th month and the rest of the extras after tax" : "Your 13th month after tax",
                see: "year" as const,
                quip: ["The annual ritual of receiving money you already earned.", "Annual bonus to your ability to pay annual bills."],
              }
            : null;
    if (!extra) return null;
    const rows: [string, string][] = [];
    if (c.price && c.price.amount > 0 && c.price.amount <= extra.amount)
      rows.push([count(Math.floor(extra.amount / c.price.amount)), c.price.recurring ? "monthly payments at your price" : "purchases at your price"]);
    const hours = extra.amount / ratesOf(c.takeHome, c.week).hour;
    rows.push([count(hours, hours < 10 ? 1 : 0), "working hours of take-home"]);
    rows.push([pesoSay(extra.amount / 12), "a month, spread over a year"]);
    return {
      id: "extra",
      kind: "list",
      figure: pesoSay(extra.amount),
      unit: "in other words",
      text: `${extra.what} comes to ${pesoSay(extra.amount)}. That's the same as:`,
      quip: joke(extra.quip),
      rows,
      basis: "calculated",
      note: "at your current take-home rate",
      see: extra.see,
      weight: 68,
    };
  },

  (c, joke) => {
    const y = lastYear();
    if (!y || y.rise <= 0) return null;
    const amount = c.slip?.gross ?? c.takeHome;
    const then = amount / (1 + y.rise);
    return {
      id: "last-year",
      kind: "figure",
      figure: percent(y.rise),
      unit: "rise in prices, in twelve months",
      text: `Consumer prices rose ${percent(y.rise)} from ${periodLabel(y.from)} to ${periodLabel(y.to)}. Your ${pesoSay(amount)} now buys what ${pesoSay(then)} bought a year earlier: ${pesoSay(amount - then)} of buying power gone, every month.`,
      quip: joke(["Inflation: the subscription you never agreed to.", "Unfortunately, inflation doesn't require your consent.", "Your purchasing power has left the group chat."]),
      basis: "official",
      note: "PSA consumer price index, all items, 2018 = 100",
      see: "inflation",
      weight: 65,
    };
  },

  (c, joke) => {
    if (c.slip && (!c.year || c.year.monthsWorked < 12 || c.year.unpaid)) return null;
    const yearly = c.slip ? (c.year?.gross ?? c.slip.gross * 12) : c.takeHome * 12;
    if (!(yearly > 0)) return null;
    const months = 1_000_000 / (yearly / 12);
    const said = months < 1 ? `${count(months * 4.345, 1)} weeks` : months < 24 ? `${count(months, 1)} months` : `${count(months / 12, 1)} years`;
    return {
      id: "million",
      kind: "figure",
      figure: said,
      unit: "to earn your first ₱1,000,000",
      text: `At ${pesoSay(yearly)} a year${c.slip ? " gross, extra months included" : " of take-home"}, your first million pesos takes ${said} to earn. To earn, not to have.`,
      quip: joke(["Keeping it is a separate and much longer project.", "Millionaire status: pending. Rent: not pending.", "A million is a lot until you divide it by rent."]),
      basis: "calculated",
      see: "time",
      weight: 60,
    };
  },

  (c, joke) => {
    const minute = ratesOf(c.takeHome, c.week).minute;
    return {
      id: "minute",
      kind: "figure",
      figure: peso(minute),
      unit: "kept, per working minute",
      text: `Every working minute earns you ${peso(minute)} of take-home. A fifteen-minute stand-up is ${pesoSay(minute * 15)}; reading this sentence took about ${pesoSay(minute / 6)}.`,
      quip: joke(["Time is money. Here's the exchange rate.", "Reading slowly is now a financial decision.", "Timekeeping has become expensive."]),
      basis: "calculated",
      note: "monthly take-home × 12, over the working minutes in a year",
      see: "time",
      weight: 55,
    };
  },

  (c, joke) => {
    if (!c.slip || !c.year) return null;
    const rate = c.slip.marginal;
    if (rate === 0)
      return {
        id: "marginal",
        kind: "figure",
        figure: "0%",
        unit: "regular monthly withholding",
        text: "This regular month falls in the zero withholding bracket. Extra income can change the annual result.",
        quip: joke(["The BIR has looked at your payslip and decided to let you go. For now.", "Tax-free. Not contribution-free. Never contribution-free."]),
        basis: "official",
        note: "NIRC Sec. 24(A)(2) as amended by RA 10963",
        see: "receipt",
        weight: 50,
      };
    return {
      id: "marginal",
      kind: "figure",
      figure: percent(rate, 0),
      unit: "tax on your next peso",
      text: `Your next peso is taxed at ${percent(rate, 0)}, but tax takes only ${share(c.slip.tax / c.slip.gross)} of your whole gross. Only the last slice pays the top rate. Contribution steps work differently.`,
      quip: joke(["Anyone who says a raise put them in a worse bracket is wrong at parties.", "The bracket isn't a trap door. It's a staircase with a toll."]),
      basis: "official",
      note: "the BIR monthly withholding table; NIRC Sec. 24(A)(2) as amended by RA 10963",
      see: "raise",
      weight: 50,
      picture: {
        type: "stairs",
        rates: c.rules.tax.monthly.map((b) => b.rate),
        at: c.rules.tax.monthly.reduce((found, b, i) => (c.slip!.taxable >= b.over ? i : found), 0),
        effective: c.slip.tax / c.slip.gross,
      },
    };
  },

  // what it would take to reach the next round number in hand
  (c, joke) => {
    if (!c.slip) return null;
    const goal = MILESTONES.find((m) => m >= c.slip!.takeHome * 1.1);
    if (goal === undefined) return null;
    const needed = grossFor(goal, c.rules);
    if (needed === null) return null;
    const round = Math.ceil(needed / 100) * 100;
    return {
      id: "milestone",
      kind: "figure",
      figure: peso(round, { cents: false }),
      unit: `gross, to take home ${peso(goal, { cents: false })}`,
      text: `To take home ${peso(goal, { cents: false })} a month you'd need about ${peso(round, { cents: false })} gross: ${pesoSay(round - c.slip.gross)} more on paper for ${pesoSay(goal - c.slip.takeHome)} more in hand.`,
      quip: joke(["Something to bring up, calmly, at your next review.", "Print it. Leave it somewhere HR will find it.", "Manifesting, but with arithmetic."]),
      basis: "calculated",
      note: "the smallest gross whose payslip reaches it, with tax and the three contributions as the only deductions",
      see: "raise",
      weight: 47,
    };
  },

  (c, joke) => {
    if (!c.slip || !c.year?.thirteenth) return null;
    const [y, m, d] = c.today.split("-").map(Number);
    if (m !== 12 || d > 24) return null;
    const left = daysBetween(c.today, `${y}-12-24`);
    return {
      id: "deadline",
      kind: "figure",
      figure: left === 0 ? "today" : `${left} day${left === 1 ? "" : "s"}`,
      unit: "until the 13th month is due",
      text: "Eligible rank-and-file employees must receive their 13th-month pay by December 24. Employers can pay it earlier.",
      quip: joke(["Or with an apology. The apology isn't legally sufficient.", "If it hasn't arrived, it's not late yet. Just suspenseful."]),
      basis: "official",
      note: "PD 851 and its implementing rules",
      see: "year",
      weight: left <= 2 ? 92 : 48,
    };
  },

  (c, joke) => {
    if (!c.slip || c.slip.gross < 35_000) return null;
    const mine = c.slip.contributions / c.slip.gross;
    const modest = 20_000;
    return {
      id: "ceilings",
      kind: "figure",
      figure: share(mine),
      unit: "of your gross, to contributions",
      text: `SSS stops counting at ₱35,000 of pay, Pag-IBIG at ₱10,000 and PhilHealth at ₱100,000, so contributions take a smaller share as pay rises: ${share(mine)} of yours, against ${share(payslip(modest, c.rules).contributions / modest)} of ₱${count(modest)}.`,
      quip: joke(["Only the tax keeps up with you. It's very loyal.", "Contributions have a ceiling. Tax has ambition."]),
      basis: "official",
      note: "SSS, PhilHealth and Pag-IBIG ceilings",
      see: "receipt",
      weight: 45,
    };
  },

  (c, joke) => {
    if (!c.slip || c.slip.gross < c.rules.pagibig.maxCompensation) return null;
    return {
      id: "pagibig",
      kind: "figure",
      figure: peso(c.slip.pagibig, { cents: false }),
      unit: "Pag-IBIG, the same on any salary past ₱10,000",
      text: `Pag-IBIG takes ${percent(c.rules.pagibig.rate, 0)} of pay but only up to ₱${count(c.rules.pagibig.maxCompensation)} of it, so it's ${peso(c.slip.pagibig, { cents: false })} a month whether you earn ₱10,000 or ₱10 million.`,
      quip: joke(["The most egalitarian line on your payslip.", "Finally, a deduction that doesn't care how well you're doing."]),
      basis: "official",
      note: "HDMF Circular No. 460",
      see: "receipt",
      weight: 42,
    };
  },

  (c, joke) => ({
    id: "daily",
    kind: "figure",
    figure: peso((c.takeHome * 12) / calendarDays(c), { cents: false }),
    unit: "a calendar day, weekends included",
    text: `Spread over all ${calendarDays(c)} days of the year, weekends and holidays included, your take-home is ${peso((c.takeHome * 12) / calendarDays(c), { cents: false })} a day.`,
    quip: joke(["Rent, mostly.", "Weekends aren't paid. They're pre-funded.", "Every day costs something. Some days just send the invoice later."]),
    basis: "calculated",
    note: `monthly take-home × 12 ÷ ${calendarDays(c)}`,
    see: "time",
    weight: 40,
  }),

  (c, joke) => {
    if (!c.slip || !c.region) return null;
    const rate = rateOn(c.region, c.today);
    const monthly = monthlyEquivalent(rate.daily, workdaysPerYear(c.week));
    const ratio = c.slip.gross / monthly;
    if (ratio < 1) return null;
    return {
      id: "minimum",
      kind: "figure",
      figure: `${count(ratio, 1)}×`,
      unit: `${c.region.name}'s wage benchmark`,
      text: `${c.region.name}'s highest listed non-agricultural rate is ₱${rate.daily} a day under ${rate.order}, about ${pesoSay(monthly)} a month. Your gross is ${count(ratio, 1)} times that.`,
      quip:
        ratio < 1.5
          ? joke(["Close enough to hear it breathing."])
          : ratio < 4
            ? joke(["Above it, which says more about the minimum than about you."])
            : joke(["Comfortably clear of it. For now."]),
      basis: "official",
      note: `NWPC regional rates, non-agriculture; the daily rate × ${workdaysPerYear(c.week)} working days ÷ 12`,
      weight: 38,
    };
  },

  (c, joke) => {
    if (!c.year || !(c.year.net13 > 0)) return null; // the 13th month alone: the law's, not a bonus
    const kilos = c.year.net13 / RICE.amount;
    return {
      id: "rice",
      kind: "figure",
      figure: count(kilos),
      unit: "kilos of rice",
      text: `Your 13th month after tax buys about ${count(kilos)} kilos of well-milled rice, at the ${RICE.source.period} national average of ₱${RICE.amount} a kilo.`,
      quip: joke(["Carbohydrates: the original store of value.", "Enough rice to have opinions about rice.", "Unlike the peso, rice has never pretended to be anything else."]),
      basis: "official",
      note: "PSA retail prices of cereals",
      see: "year",
      weight: 35,
      picture: { type: "sacks", kilos },
    };
  },

  // a working life at today's pay
  (c, joke) => {
    if (c.slip && (!c.year || c.year.monthsWorked < 12 || c.year.unpaid)) return null;
    const yearly = c.year?.kept ?? c.takeHome * 12;
    if (!(yearly > 0)) return null;
    return {
      id: "career",
      kind: "figure",
      figure: big(yearly * 40),
      unit: "kept over forty years at today's pay",
      text: `Forty years at today's take-home${c.year ? " (extra months included, the year's tax paid)" : ""} adds up to about ${big(yearly * 40)}, before any raise, any inflation or any rent.`,
      quip: joke(["A lifetime, summarised as one number. It looked bigger in your head.", "Retirement planning, in the least helpful format available.", "Spend it wisely. All of it is spoken for."]),
      basis: "calculated",
      note: "a year kept × 40; not a projection, just multiplication",
      see: "receipt",
      weight: 33,
    };
  },

];

/** Every reality that applies, strongest first. */
export function realities(c: Context): Reality[] {
  const out: Reality[] = [];
  const seen = new Set<string>();
  MAKERS.forEach((make, i) => {
    // each reality picks its joke by its own position, so neighbours don't all tell their first
    const joke = (lines: readonly string[]) => lines[Math.abs(Math.floor((c.seed ?? 0) + i * 7)) % lines.length];
    const r = make(c, joke);
    if (!r || seen.has(r.id)) return;
    seen.add(r.id);
    out.push(r);
  });
  // Keep warnings, deadlines and explicit comparisons ahead of general observations.
  for (const item of out) {
    if (item.weight <= 90 && c.seed !== undefined)
      item.weight = item.weight * 0.3 + 64 * rng(hash(item.id) ^ c.seed)();
  }
  return out.sort((a, b) => b.weight - a.weight);
}
