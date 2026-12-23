import { r2 } from "./money";
import { bracketTax, payslip, workdaysPerYear, type Workweek } from "./pay";
import type { Rules } from "./rules";

/**
 * A calendar year of one job: the basic earned month by month, the 13th-month
 * pay it earns (PD 851: a twelfth of the basic salary earned in the year),
 * any 14th, 15th or later month an employer adds, other bonuses, the
 * benefits exemption they all share, and the year's income tax as the
 * employer's annual adjustment would work it out. Pure; the view decides
 * what to say about it.
 */

/** Months of pay a year this tool takes: none past the 12 (no 13th month: managers, by law, can go without) up to 16. */
export const MIN_MONTHS = 12;
export const MAX_MONTHS = 16;

export function monthsOf(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(MAX_MONTHS, Math.max(MIN_MONTHS, Math.round(value))) : 13;
}

export interface EarlierBasic {
  /** The month (2–12, or 13 for next January) from which the current basic applies; before it, `basic`. */
  until: number;
  basic: number;
}

export interface YearInputs {
  year: number;
  /** The current monthly basic. */
  basic: number;
  /** The day employment began, when it was during this year (ISO). */
  start?: string | null;
  /** What the basic was before raises this year. */
  earlier?: EarlierBasic[];
  /** Unpaid absences or leave without pay this year, in working days. */
  unpaidDays?: number;
  /** Other bonuses and benefits that share the 13th month's exemption (a Christmas or productivity bonus). */
  otherBenefits?: number;
  /**
   * Months of pay a year, the 13th included: 13 by default; 14, 15 or 16
   * where an employer pays more (company policy, not law; each extra month
   * is counted like the 13th, a twelfth of the basic earned); 12 for none.
   */
  months?: number;
  week: Workweek;
}

export interface TaxInputs {
  /** Income tax withheld by this employer for the whole year (BIR Form 2316, or the payslips added up). */
  withheld?: number | null;
  /** Taxable pay outside the basic: overtime, holiday and night pay, taxable allowances, commissions. */
  additional?: number;
  /** Exempt 13th-month and other benefits already used at a previous job. */
  previousExempt?: number;
  /** Taxable compensation and tax withheld from the previous employer’s Form 2316. */
  previousTaxable?: number;
  previousWithheld?: number;
}

interface Month {
  month: number;
  basic: number;
  /** Share of the month employed. */
  worked: number;
  earned: number;
  contributions: number;
}

export interface Year {
  year: number;
  months: Month[];
  monthsWorked: number;
  unpaid: number;
  basicEarned: number;
  additional: number;
  contributions: number;
  /** Months of pay a year, as counted. */
  pay: number;
  thirteenth: number;
  /** The 14th month and any after it, together. */
  extraMonths: number;
  otherBenefits: number;
  /** The 13th month, the extra months and the other bonuses: everything that shares the exemption. */
  benefits: number;
  cap: number;
  /** Of the 13th month: exempt and taxable (the exemption is applied to it first). */
  exempt13: number;
  taxable13: number;
  /** Benefits above the cap, all of them. */
  taxableBenefits: number;
  /** Basic less contributions and unpaid days, plus taxable benefits, extra pay and a previous employer's. */
  taxable: number;
  taxDue: number;
  /** Incremental annual income tax attributable to the current job. */
  ownTax: number;
  /** The share of the tax due that the 13th month's taxable part accounts for. */
  taxOn13: number;
  net13: number;
  /** The tax the benefits add to the year, all of them, and what's left of them. */
  taxOnBenefits: number;
  netBenefits: number;
  /** Everything earned here in the year, before and after tax and contributions. */
  gross: number;
  kept: number;
}

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The basic for each month of the year: today's, except before each raise. */
export function basicByMonth(basic: number, earlier: readonly EarlierBasic[] = []): number[] {
  const months = Array.from({ length: 12 }, () => basic);
  // the latest raise first, so an older entry only overrides the months before it
  const sorted = [...earlier].filter((e) => e.until >= 2 && e.until <= 13 && e.basic >= 0).sort((a, b) => b.until - a.until);
  for (const e of sorted) for (let m = 1; m < e.until; m++) months[m - 1] = e.basic;
  return months;
}

/** The share of each month employed, given a start date in this year. */
export function workedByMonth(year: number, start?: string | null): number[] {
  const worked = Array.from({ length: 12 }, () => 1);
  const m = start ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(start) : null;
  if (!m) return worked;
  const [sy, sm, sd] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (sy < year) return worked;
  if (sy > year) return worked.map(() => 0);
  for (let i = 1; i <= 12; i++) {
    if (i < sm) worked[i - 1] = 0;
    else if (i === sm) worked[i - 1] = (daysIn(year, i) - sd + 1) / daysIn(year, i);
  }
  return worked;
}

export function computeYear(input: YearInputs, rules: Rules, tax: TaxInputs = {}): Year {
  const basics = basicByMonth(input.basic, input.earlier);
  const worked = workedByMonth(input.year, input.start);
  const months: Month[] = basics.map((basic, i) => {
    const earned = r2(basic * worked[i]);
    return { month: i + 1, basic, worked: worked[i], earned, contributions: worked[i] > 0 ? payslip(earned, rules).contributions : 0 };
  });
  const earnedTotal = months.reduce((sum, m) => sum + m.earned, 0);
  const daily = (input.basic * 12) / workdaysPerYear(input.week);
  const unpaid = r2(Math.min(earnedTotal, Math.max(0, input.unpaidDays ?? 0) * daily));
  const basicEarned = r2(earnedTotal - unpaid);
  const contributions = r2(months.reduce((sum, m) => sum + m.contributions, 0));
  const pay = monthsOf(input.months ?? 13);
  const twelfth = r2(basicEarned / 12);
  // A December starter after the first has less than one month by year-end.
  const thirteenth = pay >= 13 && worked.some((fraction) => fraction === 1) ? twelfth : 0;
  const extraMonths = r2(twelfth * Math.max(0, pay - 13));
  const otherBenefits = r2(Math.max(0, input.otherBenefits ?? 0));
  const benefits = r2(thirteenth + extraMonths + otherBenefits);
  const cap = r2(Math.max(0, rules.tax.benefitsCap - Math.max(0, tax.previousExempt ?? 0)));
  // the exemption is applied to the 13th month first, then to the rest
  const exempt13 = Math.min(thirteenth, cap);
  const taxable13 = r2(thirteenth - exempt13);
  const taxableBenefits = r2(Math.max(0, benefits - cap));

  const additional = Math.max(0, tax.additional ?? 0);
  const previous = Math.max(0, tax.previousTaxable ?? 0);
  const extra = additional + previous;
  const regular = Math.max(0, basicEarned - contributions);
  const taxable = r2(regular + taxableBenefits + extra);
  const taxDue = bracketTax(taxable, rules.tax.annual);
  const withoutBenefits = bracketTax(r2(regular + extra), rules.tax.annual);
  const taxOnBenefits = r2(taxDue - withoutBenefits);
  const taxOn13 = taxableBenefits > 0 ? r2((taxOnBenefits * taxable13) / taxableBenefits) : 0;

  // Attribute only the incremental tax to this job. Prior taxable pay is not gross here.
  const ownTax = r2(taxDue - bracketTax(previous, rules.tax.annual));
  const gross = r2(basicEarned + benefits + additional);
  return {
    year: input.year,
    months,
    monthsWorked: worked.reduce((a, b) => a + b, 0),
    unpaid,
    basicEarned,
    additional,
    contributions,
    pay,
    thirteenth,
    extraMonths,
    otherBenefits,
    benefits,
    cap,
    exempt13,
    taxable13,
    taxableBenefits,
    taxable,
    taxDue,
    ownTax,
    taxOn13,
    net13: r2(thirteenth - taxOn13),
    taxOnBenefits,
    netBenefits: r2(benefits - taxOnBenefits),
    gross,
    kept: r2(gross - contributions - ownTax),
  };
}

export type Outcome =
  | { kind: "unknown"; taxDue: number; missing: "withheld" }
  | { kind: "refund" | "deficiency" | "even"; taxDue: number; withheld: number; difference: number };

/** Whether the year's withholding covered the year's tax. Without the amount actually withheld there's no answer, only the tax due. */
export function reconcile(year: Year, tax: TaxInputs): Outcome {
  if (tax.withheld === undefined || tax.withheld === null || !Number.isFinite(tax.withheld) || tax.withheld < 0 ||
    (tax.previousTaxable !== undefined && tax.previousWithheld === undefined) ||
    (tax.previousWithheld !== undefined && (tax.previousTaxable === undefined || !Number.isFinite(tax.previousWithheld) || tax.previousWithheld < 0))) return { kind: "unknown", taxDue: year.taxDue, missing: "withheld" };
  const withheld = r2(tax.withheld + Math.max(0, tax.previousWithheld ?? 0));
  const difference = r2(withheld - year.taxDue);
  const kind = difference === 0 ? "even" : difference > 0 ? "refund" : "deficiency";
  return { kind, taxDue: year.taxDue, withheld, difference };
}
