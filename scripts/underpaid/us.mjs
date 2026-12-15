// United States: the BLS Occupational Employment and Wage Statistics (OEWS),
// national and a few states, cross-industry, read from the BLS Public Data
// API (www.bls.gov refuses automated clients; the API is the official way in).
//
// Without a registration key the API allows about 25 queries a day of up to
// 25 series each, so the series are packed 25 to a query: a run costs
// ceil(series / 25) queries (21 as configured). Don't run it in a loop.
//
// A new release: bump YEAR and PUBLISHED, re-check the SOC titles below
// against the release's own occupation list, and run
// `node scripts/salaries.mjs US`.

/** The OEWS reference year: estimates are for May of it. */
const YEAR = "2025";
/** When BLS released that year's national estimates (news release USDL-26-0725). */
const PUBLISHED = "2026-05-15";

const API = "https://api.bls.gov/publicAPI/v2/timeseries/data/";
const PER_QUERY = 25;
const USER_AGENT = "aclt.dev salary dataset refresh (static site; scripts/salaries.mjs)";

/**
 * Occupation id → SOC 2018 code and title as OEWS publishes it, and how well
 * it matches. Candidates left out on purpose:
 *   data-analyst     no SOC occupation; analysts are spread over 15-2051, 13-1111, 13-1161, 15-1211…
 *   product-manager  no SOC occupation; product managers are coded under several management titles
 */
const OCCUPATIONS = [
  ["software-developer", "15-1252", "Software Developers", "exact"],
  ["web-developer", "15-1254", "Web Developers", "exact"],
  ["qa-tester", "15-1253", "Software Quality Assurance Analysts and Testers", "exact"],
  // network administrators share the code with systems administrators
  ["systems-administrator", "15-1244", "Network and Computer Systems Administrators", "broader",
    "Network and computer systems administrators install, configure and support an organization's networks and computer systems: network administrators are counted here too."],
  ["database-administrator", "15-1242", "Database Administrators", "exact"],
  // SOC has no "network engineer": architects design networks, administrators run them (15-1244)
  ["network-engineer", "15-1241", "Computer Network Architects", "related",
    "Computer network architects design and build data communication networks; network administrators who keep them running are counted with systems administrators (15-1244)."],
  ["security-analyst", "15-1212", "Information Security Analysts", "exact"],
  ["data-scientist", "15-2051", "Data Scientists", "exact"],
  ["systems-analyst", "15-1211", "Computer Systems Analysts", "exact"],
  ["it-support", "15-1232", "Computer User Support Specialists", "exact"],
  // the SOC category also covers web designers and digital interface work beyond UX/UI
  ["ux-designer", "15-1255", "Web and Digital Interface Designers", "broader",
    "Web and digital interface designers design websites and digital user interfaces, including UX/UI designers, web designers and some who optimise sites for search."],
  ["graphic-designer", "27-1024", "Graphic Designers", "exact"],
  ["it-manager", "11-3021", "Computer and Information Systems Managers", "exact"],
  // SOC files project managers who manage a function (construction, IT) under that function's managers
  ["project-manager", "13-1082", "Project Management Specialists", "related",
    "Project management specialists coordinate a project's schedule, budget and staff across industries; project managers who are construction, IT or other functional managers are counted with those managers instead."],
  ["accountant", "13-2011", "Accountants and Auditors", "exact"],
  ["bookkeeper", "43-3031", "Bookkeeping, Accounting, and Auditing Clerks", "exact"],
  ["financial-analyst", "13-2051", "Financial and Investment Analysts", "exact"],
  ["hr-specialist", "13-1071", "Human Resources Specialists", "exact"],
  // includes market research analysts
  ["marketing-specialist", "13-1161", "Market Research Analysts and Marketing Specialists", "broader",
    "Market research analysts and marketing specialists research markets and plan marketing campaigns: market research analysts are counted here too."],
  // SOC splits sales representatives by what they sell; this is the largest group
  ["sales-representative", "41-4012", "Sales Representatives, Wholesale and Manufacturing, Except Technical and Scientific Products", "related",
    "Sales representatives who sell goods for wholesalers or manufacturers to businesses; those selling services, technical or scientific products, insurance, financial services or advertising are separate SOC occupations."],
  ["customer-service", "43-4051", "Customer Service Representatives", "exact"],
  ["administrative-assistant", "43-6014", "Secretaries and Administrative Assistants, Except Legal, Medical, and Executive", "exact",
    "Executive, legal and medical secretaries and assistants are separate SOC occupations and not in these figures."],
  ["receptionist", "43-4171", "Receptionists and Information Clerks", "exact"],
  ["registered-nurse", "29-1141", "Registered Nurses", "exact",
    "Nurse practitioners, nurse anesthetists and nurse midwives are separate SOC occupations and not in these figures."],
  ["doctor", "29-1215", "Family Medicine Physicians", "exact"],
  ["pharmacist", "29-1051", "Pharmacists", "exact"],
  ["medical-technologist", "29-2010", "Clinical Laboratory Technologists and Technicians", "exact"],
  ["physical-therapist", "29-1123", "Physical Therapists", "exact"],
  ["caregiver", "31-1120", "Home Health and Personal Care Aides", "exact",
    "Nursing assistants in hospitals and care homes are a separate SOC occupation (31-1131) and not in these figures."],
  ["secondary-teacher", "25-2031", "Secondary School Teachers, Except Special and Career/Technical Education", "exact"],
  ["primary-teacher", "25-2021", "Elementary School Teachers, Except Special Education", "exact"],
  // the minor group: every subject, plus graduate teaching assistants
  ["university-lecturer", "25-1000", "Postsecondary Teachers", "broader",
    "Postsecondary teachers of every subject at universities, colleges and community colleges, including graduate teaching assistants."],
  ["civil-engineer", "17-2051", "Civil Engineers", "exact"],
  ["mechanical-engineer", "17-2141", "Mechanical Engineers", "exact"],
  ["electrical-engineer", "17-2071", "Electrical Engineers", "exact"],
  ["electronics-engineer", "17-2072", "Electronics Engineers, Except Computer", "exact"],
  ["architect", "17-1011", "Architects, Except Landscape and Naval", "exact"],
  ["lawyer", "23-1011", "Lawyers", "exact"],
  ["electrician", "47-2111", "Electricians", "exact"],
  ["plumber", "47-2152", "Plumbers, Pipefitters, and Steamfitters", "exact"],
  // also cutters, solderers and brazers
  ["welder", "51-4121", "Welders, Cutters, Solderers, and Brazers", "broader",
    "Welders, cutters, solderers and brazers who join or cut metal by hand: cutters, solderers and brazers are counted here too."],
  ["carpenter", "47-2031", "Carpenters", "exact"],
  ["motor-mechanic", "49-3023", "Automotive Service Technicians and Mechanics", "exact"],
  ["truck-driver", "53-3032", "Heavy and Tractor-Trailer Truck Drivers", "exact",
    "Light truck and delivery drivers are a separate SOC occupation (53-3033) and not in these figures."],
  // only restaurant cooks: fast food, institution, short order and head cooks are separate
  ["cook", "35-2014", "Cooks, Restaurant", "related",
    "Cooks in restaurants; chefs and head cooks, fast food, institution and cafeteria, short-order and private-household cooks are separate SOC occupations."],
  ["waiter", "35-3031", "Waiters and Waitresses", "exact"],
  ["cashier", "41-2011", "Cashiers", "exact"],
  ["shop-salesperson", "41-2031", "Retail Salespersons", "exact"],
  ["security-guard", "33-9032", "Security Guards", "exact"],
  ["cleaner", "37-2011", "Janitors and Cleaners, Except Maids and Housekeeping Cleaners", "exact",
    "Maids and housekeeping cleaners are a separate SOC occupation (37-2012) and not in these figures."],
];

/** States, by FIPS code: only the occupations in STATE_OCCUPATIONS, to stay inside the API's daily budget. */
const STATES = [
  ["06", "US-CA", "California"],
  ["36", "US-NY", "New York"],
  ["48", "US-TX", "Texas"],
  ["53", "US-WA", "Washington"],
];
const STATE_OCCUPATIONS = ["software-developer", "web-developer", "security-analyst", "data-scientist", "it-manager", "registered-nurse"];

/**
 * OEWS datatypes read (the last two digits of a series id). Annual figures
 * only: the hourly ones are the same pay divided by 2,080.
 */
const MEASURES = { "01": "employment", "04": "mean", 11: "p10", 12: "p25", 13: "median", 14: "p75", 15: "p90" };
const MEASURE_NAMES = { mean: "annual mean", p10: "10th percentile", p25: "25th percentile", median: "median", p75: "75th percentile", p90: "90th percentile", employment: "employment" };

const SOURCE = "bls-oews-" + YEAR;
const DEFINITION = "oews-wages";

/** OE + not seasonally adjusted + N(ational)/S(tate) + area (7) + industry (6, cross-industry) + SOC (6) + datatype (2). */
const seriesId = (area, soc, datatype) => `OEU${area.prefix}${area.code7}000000${soc.replace("-", "")}${datatype}`;

const NATION = { prefix: "N", code7: "0000000", area: { level: "national", code: "US", name: "United States" } };
const areas = [
  { ...NATION, occupations: OCCUPATIONS },
  ...STATES.map(([fips, code, name]) => ({
    prefix: "S",
    code7: `${fips}00000`,
    area: { level: "region", code, name },
    occupations: OCCUPATIONS.filter(([id]) => STATE_OCCUPATIONS.includes(id)),
  })),
];

/** One POST to the API, with the same honest, anonymous user agent as every other download. */
async function query(seriesid) {
  const response = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": USER_AGENT },
    body: JSON.stringify({ seriesid, startyear: YEAR, endyear: YEAR }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`${API}: HTTP ${response.status}`);
  const body = await response.json();
  // Anything but "this series doesn't exist" is a failure: a quota, a malformed id, an outage.
  const messages = (body.message ?? []).filter((m) => !/^Series does not exist for Series \w+$/.test(m));
  if (body.status !== "REQUEST_SUCCEEDED" || messages.length) throw new Error(`BLS API: ${body.status}: ${(body.message ?? []).join("; ")}`);
  return body.Results.series;
}

/** What one series says for May of YEAR: a number, or why there is none. */
function reading(series) {
  if (!series || series.data.length === 0) return { missing: "not published" };
  const point = series.data.find((d) => d.year === YEAR && d.period === "A01");
  if (!point) throw new Error(`${series.seriesID}: no ${YEAR} annual value (the API has ${series.data.map((d) => d.year + d.period).join(", ")})`);
  const notes = (point.footnotes ?? []).map((f) => f?.text).filter(Boolean);
  const value = Number(point.value.replace(/,/g, ""));
  if (point.value.trim() !== "" && Number.isFinite(value) && value > 0) return { value, notes };
  // A dash and its footnote: top-coded, or not released. Never store a cap as a measurement.
  const topCoded = notes.some((n) => /equal to or greater than|greater than or equal to/i.test(n));
  return { missing: topCoded ? "top-coded" : "not released", notes };
}

export async function collect({ retrieved }) {
  const wanted = [];
  for (const area of areas)
    for (const [occupation, soc] of area.occupations)
      for (const datatype of Object.keys(MEASURES)) wanted.push({ id: seriesId(area, soc, datatype), area, occupation, datatype });

  const found = new Map();
  for (let i = 0; i < wanted.length; i += PER_QUERY) {
    const ids = wanted.slice(i, i + PER_QUERY).map((w) => w.id);
    for (const s of await query(ids)) found.set(s.seriesID, s);
  }

  const records = [];
  const omitted = [];
  for (const area of areas) {
    for (const [occupation, soc, title, match, matchNote] of area.occupations) {
      const values = {};
      const flags = new Set();
      let count;
      let absent = 0;
      for (const [datatype, measure] of Object.entries(MEASURES)) {
        const series = found.get(seriesId(area, soc, datatype));
        const r = reading(series);
        if (r.missing === "not published" && (!series || series.data.length === 0)) absent++;
        if (r.missing) {
          if (r.missing === "top-coded") flags.add(`The ${MEASURE_NAMES[measure]} is above the highest wage OEWS publishes, so it is left out.`);
          else omitted.push(`${title} (${soc}), ${area.area.name}: BLS does not publish the ${MEASURE_NAMES[measure]}.`);
          continue;
        }
        for (const n of r.notes) flags.add(n);
        if (measure === "employment") count = { n: Math.round(r.value), of: "employment" };
        else values[measure] = r.value;
      }
      // Every series of a national occupation missing means the code is wrong, not unpublished.
      if (absent === Object.keys(MEASURES).length && area.area.level === "national")
        throw new Error(`${soc} ${title}: no OEWS series at all; check the code against the ${YEAR} occupation list`);
      if (Object.keys(values).length === 0) continue;
      records.push({
        occupation,
        source: SOURCE,
        code: { code: soc, title },
        match,
        ...(matchNote ? { matchNote } : {}),
        area: area.area,
        industry: null,
        definition: DEFINITION,
        per: "year",
        values,
        ...(count ? { count } : {}),
        flags: [...flags],
      });
    }
  }

  const source = {
    id: SOURCE,
    title: `Occupational Employment and Wage Statistics, May ${YEAR}`,
    publisher: "U.S. Bureau of Labor Statistics",
    url: `https://www.bls.gov/oes/${YEAR}/may/oes_nat.htm`,
    data: [API],
    licence: "Public domain (work of the U.S. federal government)",
    licenceUrl: "https://www.bls.gov/opub/copyright-information.htm",
    attribution: `Source: U.S. Bureau of Labor Statistics, Occupational Employment and Wage Statistics, May ${YEAR}. BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.`,
    period: `${YEAR}-05`,
    published: PUBLISHED,
    retrieved,
    classification: "SOC 2018 (Standard Occupational Classification), as used by OEWS",
    definitions: [
      {
        id: DEFINITION,
        says:
          "Straight-time gross pay before deductions: the base rate, cost-of-living allowances, guaranteed pay, hazardous-duty pay, incentive pay including commissions and production bonuses, tips, and on-call pay. Overtime pay, shift differentials, nonproduction bonuses, back pay, jury duty pay, severance pay, tuition reimbursements and employer-paid benefits are left out.",
        includes: "base-allowances",
        bonuses: false,
        overtime: false,
        who: "Wage and salary workers in nonfarm establishments, full-time and part-time; the self-employed, owners and partners of unincorporated firms, household workers and unpaid family workers are not counted.",
      },
    ],
    notes: [
      "Annual wages are the hourly wage times 2,080 hours (52 weeks of 40 hours), whatever hours people actually work; for occupations that don't usually work year-round full time, such as teachers, BLS publishes an annual salary instead.",
      "OEWS estimates come from six semiannual survey panels collected over three years; wages from the older panels are brought forward to the reference month with the Employment Cost Index.",
      "Cross-industry figures: every industry, public and private, together.",
      "Employment is the estimated number of jobs in the occupation, not people, and excludes the self-employed.",
      ...omitted,
    ],
  };
  return { sources: [source], records };
}
