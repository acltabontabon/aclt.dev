/**
 * The statutory rules for a salaried private-sector employee in the
 * Philippines, versioned by the day each took effect. Data, not logic: pay.ts
 * applies them. Each set names the law or circular it comes from and where it
 * was read. A new circular is a new entry with a later `from`, never an edit
 * to an old one, so a past year still computes the way it was.
 */

export interface Source {
  label: string;
  url: string;
  /** When it was read there. */
  read: string;
}

/** tax = base + rate × (amount − over), for the highest bracket whose `over` the amount exceeds. */
export interface Bracket {
  over: number;
  base: number;
  rate: number;
}

export interface TaxRules {
  from: string;
  basis: string;
  /** The graduated rates on annual taxable income (Sec. 24(A)(2), NIRC as amended). */
  annual: Bracket[];
  /** BIR's monthly withholding table on compensation, as published (its fixed amounts are rounded). */
  monthly: Bracket[];
  /** 13th-month pay and other benefits are exempt up to this much a year (Sec. 32(B)(7)(e)). */
  benefitsCap: number;
  sources: Source[];
}

export interface SssRules {
  from: string;
  basis: string;
  /** Shares of the monthly salary credit. */
  employee: number;
  employer: number;
  mscMin: number;
  mscMax: number;
  /** Credits above this go to the Mandatory Provident Fund (WISP) rather than regular SS. */
  regularMax: number;
  /** Employer-only Employees' Compensation contribution, by salary credit. */
  ec: { threshold: number; low: number; high: number };
  sources: Source[];
}

export interface PhilHealthRules {
  from: string;
  basis: string;
  rate: number;
  floor: number;
  ceiling: number;
  /** The employee's half. */
  employeeShare: number;
  sources: Source[];
}

export interface PagIbigRules {
  from: string;
  basis: string;
  /** Monthly compensation at or below this pays the lower rate. */
  lowUpTo: number;
  lowRate: number;
  rate: number;
  employerRate: number;
  /** Contributions are computed on at most this much. */
  maxCompensation: number;
  sources: Source[];
}

const TRAIN_2023: Bracket[] = [
  { over: 0, base: 0, rate: 0 },
  { over: 250_000, base: 0, rate: 0.15 },
  { over: 400_000, base: 22_500, rate: 0.2 },
  { over: 800_000, base: 102_500, rate: 0.25 },
  { over: 2_000_000, base: 402_500, rate: 0.3 },
  { over: 8_000_000, base: 2_202_500, rate: 0.35 },
];

const MONTHLY_2023: Bracket[] = [
  { over: 0, base: 0, rate: 0 },
  { over: 20_833, base: 0, rate: 0.15 },
  { over: 33_333, base: 1_875, rate: 0.2 },
  { over: 66_667, base: 8_541.8, rate: 0.25 },
  { over: 166_667, base: 33_541.8, rate: 0.3 },
  { over: 666_667, base: 183_541.8, rate: 0.35 },
];

const TRAIN_2018: Bracket[] = [
  { over: 0, base: 0, rate: 0 },
  { over: 250_000, base: 0, rate: 0.2 },
  { over: 400_000, base: 30_000, rate: 0.25 },
  { over: 800_000, base: 130_000, rate: 0.3 },
  { over: 2_000_000, base: 490_000, rate: 0.32 },
  { over: 8_000_000, base: 2_410_000, rate: 0.35 },
];

const MONTHLY_2018: Bracket[] = [
  { over: 0, base: 0, rate: 0 },
  { over: 20_833, base: 0, rate: 0.2 },
  { over: 33_333, base: 2_500, rate: 0.25 },
  { over: 66_667, base: 10_833.33, rate: 0.3 },
  { over: 166_667, base: 40_833.33, rate: 0.32 },
  { over: 666_667, base: 200_833.33, rate: 0.35 },
];

const TRAIN_LAW: Source = { label: "Republic Act No. 10963 (TRAIN), Secs. 5 and 9", url: "https://lawphil.net/statutes/repacts/ra2017/ra_10963_2017.html", read: "2026-12-15" };
const RR_11_2018: Source = { label: "BIR Revenue Regulations No. 11-2018, Annex E (withholding tax tables on compensation)", url: "https://bir-cdn.bir.gov.ph/local/pdf/Annex%20E%20RR%2011-2018.pdf", read: "2026-12-14" };
const RR_EXEMPT: Source = { label: "BIR Revenue Regulations No. 11-2018, Sec. 2.78.1(B)(11)–(13): benefits up to ₱90,000, contributions, minimum wage", url: "https://bir-cdn.bir.gov.ph/local/pdf/RR%20No.%2011-2018.pdf", read: "2026-12-14" };

export const TAX: TaxRules[] = [
  { from: "2018-01-01", basis: "TRAIN law, first schedule (2018 to 2022)", annual: TRAIN_2018, monthly: MONTHLY_2018, benefitsCap: 90_000, sources: [TRAIN_LAW, RR_11_2018, RR_EXEMPT] },
  { from: "2023-01-01", basis: "TRAIN law, second schedule (2023 onward)", annual: TRAIN_2023, monthly: MONTHLY_2023, benefitsCap: 90_000, sources: [TRAIN_LAW, RR_11_2018, RR_EXEMPT] },
];

const SSS: SssRules[] = [
  {
    from: "2025-01-01",
    basis: "RA 11199 schedule, 15% (SSS Circular 2024-006)",
    employee: 0.05,
    employer: 0.1,
    mscMin: 5_000,
    mscMax: 35_000,
    regularMax: 20_000,
    ec: { threshold: 15_000, low: 10, high: 30 },
    sources: [
      { label: "SSS Circular No. 2024-006, schedule of contributions effective January 2025", url: "https://www.sss.gov.ph/wp-content/uploads/2024/12/2025-SSS-Contribution-Table-rev.pdf", read: "2026-12-14" },
      { label: "SSS contribution rates and Employees’ Compensation", url: "https://www.sss.gov.ph/pay-contribution", read: "2026-12-15" },
      { label: "Republic Act No. 11199 (Social Security Act of 2018), Sec. 4", url: "https://lawphil.net/statutes/repacts/ra2019/ra_11199_2019.html", read: "2026-12-14" },
    ],
  },
];

const PHILHEALTH: PhilHealthRules[] = [
  {
    from: "2024-01-01",
    basis: "Universal Health Care Act (RA 11223), 5% premium",
    rate: 0.05,
    floor: 10_000,
    ceiling: 100_000,
    employeeShare: 0.5,
    sources: [
      { label: "PhilHealth Circular No. 2020-0005 (Rev. 1)", url: "https://www.philhealth.gov.ph/circulars/2020/circ2020-0005.pdf", read: "2026-12-14" },
      { label: "PhilHealth Advisory No. 2025-0002: the rate remains 5%", url: "https://www.philhealth.gov.ph/advisories/2025/PA2025-0002.pdf", read: "2026-12-14" },
      { label: "PhilHealth Advisory 2018-0003, splitting odd centavos", url: "https://www.philhealth.gov.ph/advisories/2018/adv2018-0003.pdf#page=2", read: "2026-12-15" },
      { label: "Republic Act No. 11223 (Universal Health Care Act), Sec. 10", url: "https://lawphil.net/statutes/repacts/ra2019/ra_11223_2019.html", read: "2026-12-14" },
    ],
  },
];

const PAGIBIG: PagIbigRules[] = [
  {
    from: "2024-02-01",
    basis: "HDMF Circular No. 460, maximum fund salary ₱10,000",
    lowUpTo: 1_500,
    lowRate: 0.01,
    rate: 0.02,
    employerRate: 0.02,
    maxCompensation: 10_000,
    sources: [
      {
        label: "HDMF Circular No. 460, attached to DMW Advisory 37-2025",
        url: "https://dmw.gov.ph/archives/v1/resources/dsms/DMW/ISN-EXT/2025/DMW-ADVISORY-37-2025.pdf#page=2",
        read: "2026-12-14",
      },
    ],
  },
];

export interface Rules {
  /** The day they were chosen for. */
  on: string;
  tax: TaxRules;
  sss: SssRules;
  philhealth: PhilHealthRules;
  pagibig: PagIbigRules;
}

function latest<T extends { from: string }>(list: readonly T[], day: string): T {
  let found = list[0];
  for (const item of list) if (item.from <= day) found = item;
  return found;
}

/** The rules in force on an ISO day. Before the first known date, the earliest known set. */
export function rulesOn(day: string): Rules {
  return { on: day, tax: latest(TAX, day), sss: latest(SSS, day), philhealth: latest(PHILHEALTH, day), pagibig: latest(PAGIBIG, day) };
}

/** When these rules were last checked against their sources. */
export const REVIEWED = "2026-12-14";
