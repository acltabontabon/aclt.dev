import { MAX_AMOUNT, r2 } from "./money";
import type { Bracket, PagIbigRules, PhilHealthRules, Rules, SssRules } from "./rules";

/**
 * One month's pay, the way a payslip works it out: gross basic, less the
 * employee's mandatory contributions, less withholding tax on what's left.
 * Pure arithmetic on rules.ts; no presentation and no opinions.
 *
 * Scope: a salaried private-sector employee paid a fixed monthly basic, with
 * one employer. Contributions are computed on the basic alone (SSS and
 * Pag-IBIG would also count some allowances), and nothing else is deducted:
 * loans, HMO dependants and union dues are between you and HR.
 */

export function bracketTax(amount: number, brackets: readonly Bracket[]): number {
  if (!(amount > 0)) return 0;
  // Calculate in centavos and percentage points. Multiplying pesos by
  // 0.35 first can lose a half-centavo tie on large taxable amounts.
  const cents = Math.round(amount * 100);
  for (let i = brackets.length - 1; i >= 0; i--) {
    const { over, base, rate } = brackets[i];
    const excess = cents - Math.round(over * 100);
    if (excess > 0) return (Math.round(base * 100) + Math.round((excess * (rate * 100)) / 100)) / 100;
  }
  return 0;
}

/** The rate on the next peso. */
export function marginalRate(amount: number, brackets: readonly Bracket[]): number {
  let rate = 0;
  for (const b of brackets) if (amount >= b.over) rate = b.rate;
  return rate;
}

export interface SssShare {
  /** Monthly salary credit: the compensation rounded to its ₱500 bracket, between the floor and the ceiling. */
  msc: number;
  /** Of the employee's share, what goes to regular SS and what to the provident fund (MPF/WISP). */
  regular: number;
  mpf: number;
  employee: number;
  employer: number;
  ec: number;
}

/**
 * SSS: the compensation falls in a ₱500-wide range whose credit is its middle
 * rounded up (below ₱5,250 → ₱5,000; ₱5,250–₱5,749.99 → ₱5,500; …).
 */
export function sss(compensation: number, rules: SssRules): SssShare {
  const credit = Math.floor((Math.max(0, compensation) + 250) / 500) * 500;
  const msc = Math.min(rules.mscMax, Math.max(rules.mscMin, credit));
  const employee = r2(msc * rules.employee);
  const regular = r2(Math.min(msc, rules.regularMax) * rules.employee);
  const ec = msc >= rules.ec.threshold ? rules.ec.high : rules.ec.low;
  return { msc, ec, regular, mpf: r2(employee - regular), employee, employer: r2(msc * rules.employer) };
}

export function philhealth(basic: number, rules: PhilHealthRules): { premium: number; employee: number; basis: number } {
  const basis = Math.min(rules.ceiling, Math.max(rules.floor, basic));
  const premium = r2(basis * rules.rate);
  // Split the rounded premium in centavos. The employer absorbs any odd centavo.
  const employee = Math.floor(Math.round(premium * 100) * rules.employeeShare) / 100;
  return { premium, employee, basis };
}

export function pagibig(compensation: number, rules: PagIbigRules): { employee: number; employer: number; basis: number } {
  const basis = Math.min(rules.maxCompensation, Math.max(0, compensation));
  const rate = compensation <= rules.lowUpTo ? rules.lowRate : rules.rate;
  return { employee: r2(basis * rate), employer: r2(basis * rules.employerRate), basis };
}

export interface Payslip {
  gross: number;
  sss: SssShare;
  philhealth: number;
  pagibig: number;
  contributions: number;
  /** Gross less the employee's mandatory contributions. */
  taxable: number;
  tax: number;
  takeHome: number;
  /** The withholding table's rate on the next peso. */
  marginal: number;
}

export function payslip(gross: number, rules: Rules): Payslip {
  const g = r2(Math.max(0, gross));
  const s = sss(g, rules.sss);
  const ph = philhealth(g, rules.philhealth).employee;
  const pi = pagibig(g, rules.pagibig).employee;
  const contributions = r2(s.employee + ph + pi);
  const taxable = r2(Math.max(0, g - contributions));
  const tax = bracketTax(taxable, rules.tax.monthly);
  return { gross: g, sss: s, philhealth: ph, pagibig: pi, contributions, taxable, tax, takeHome: r2(g - contributions - tax), marginal: marginalRate(taxable, rules.tax.monthly) };
}

/**
 * The gross a take-home would come from if tax and the three contributions
 * were the only deductions. Take-home isn't strictly increasing in gross: a
 * new SSS bracket (every ₱500 from ₱5,250 to ₱34,750) costs ₱25 and Pag-IBIG's
 * step at ₱1,500 costs ₱15, so a take-home can be reached, lost and reached
 * again further up. This is the smallest gross that reaches it, to the
 * centavo; callers say it as "about".
 */
export function grossFor(takeHome: number, rules: Rules): number | null {
  if (!Number.isFinite(takeHome) || !(takeHome > 0)) return null;
  const top = Math.min(MAX_AMOUNT, takeHome * 2 + 10_000);
  if (payslip(top, rules).takeHome < takeHome) return null;
  // between the cliffs take-home only rises, so the first stretch that gets there holds the answer
  const cliffs = [rules.pagibig.lowUpTo + 0.01];
  for (let at = rules.sss.mscMin + 250; at < rules.sss.mscMax; at += 500) cliffs.push(at);
  let lo = 0;
  for (const cliff of cliffs.filter((x) => x < top).concat(top)) {
    const end = cliff === top ? top : cliff - 0.01;
    if (lo <= end && payslip(end, rules).takeHome >= takeHome) {
      // Search centavos, including the first cent of a take-home plateau.
      let from = Math.round(lo * 100);
      let to = Math.round(end * 100);
      while (from < to) {
        const mid = Math.floor((from + to) / 2);
        if (payslip(mid / 100, rules).takeHome >= takeHome) to = mid;
        else from = mid + 1;
      }
      return from / 100;
    }
    lo = cliff;
  }
  return null;
}

export interface Workweek {
  /** 5 or 6 working days a week. */
  days: 5 | 6;
  hours: number;
}

export const DEFAULT_WEEK: Workweek = { days: 5, hours: 8 };

/** Estimated scheduled days before holidays, using 365 days less 52 or 104 rest days. */
export function workdaysPerYear(week: Workweek): number {
  return week.days === 6 ? 313 : 261;
}

export interface Rates {
  day: number;
  hour: number;
  minute: number;
}

/** What a monthly amount comes to per working day, hour and minute. */
export function ratesOf(monthly: number, week: Workweek): Rates {
  const day = (monthly * 12) / workdaysPerYear(week);
  const hour = day / Math.max(1, week.hours);
  return { day, hour, minute: hour / 60 };
}

/** Working hours in a year. */
export function hoursPerYear(week: Workweek): number {
  return workdaysPerYear(week) * week.hours;
}
