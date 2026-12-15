// United Kingdom: the ONS Annual Survey of Hours and Earnings (ASHE),
// Table 14 (occupation by four-digit SOC 2020), gross annual pay of
// full-time employee jobs: Table 14.7a for the figures, 14.7b for their
// coefficients of variation. National only.
//
// The newest edition is found at run time from the dataset page's JSON
// (`<page>/data`): the highest year wins, "revised" over "provisional" for
// the same year. To pin one instead, set EDITION (e.g. "2025revised").
// A new edition: run `node scripts/salaries.mjs GB`; it throws if a mapped
// code is gone or retitled, so re-check the mapping below against the new
// file when it does.
//
// Regions (ASHE Table 15) are left out on purpose: at four digits it
// publishes no percentiles by region, most IT units have no regional median
// outside London, Northern Ireland isn't broken out, and the zip is ~67 MB.
import { download, unzip, workbook } from "./xlsx.mjs";

/** null = the newest edition on the dataset page; or pin one, e.g. "2026provisional". */
const EDITION = null;

const ONS = "https://www.ons.gov.uk";
// The page keeps its SOC 2010 address; its editions since 2021 are in SOC 2020.
const PAGE = "/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/occupation4digitsoc2010ashetable14";
const SHEET = "Full-Time";
const DEFINITION = "ashe-annual-gross";

/**
 * Occupation id → SOC 2020 code and title exactly as Table 14 prints them,
 * and how well it matches. Titles are checked against the file. Left out:
 *   product-manager  no SOC 2020 unit: the coding index spreads product managers over
 *                    3556, 2132, 2161, 1121, 1131 and others by industry
 */
const OCCUPATIONS = [
  ["software-developer", "2134", "Programmers and software development professionals", "exact"],
  // the SOC 2020 coding index codes "web developer" here, with every other programmer
  ["web-developer", "2134", "Programmers and software development professionals", "broader",
    "Programmers and software development professionals of every kind: SOC 2020 codes web developers here together with software engineers, developers and programmers."],
  ["qa-tester", "2136", "IT quality and testing professionals", "exact"],
  // systems and network administrators share this technicians' unit with IT operations staff
  ["systems-administrator", "3131", "IT operations technicians", "broader",
    "IT operations technicians run and administer computer systems and networks: systems and network administrators are counted here with IT operations and data centre staff."],
  // database administrators share the unit with people who manage website content
  ["database-administrator", "3133", "Database administrators and web content technicians", "broader",
    "Database administrators and web content technicians: website administrators and content editors are counted here too."],
  ["network-engineer", "2137", "IT network professionals", "exact"],
  ["security-analyst", "2135", "Cyber security professionals", "exact"],
  // no data science unit: the coding index puts data scientists in computing here (in statistics, 2433)
  ["data-scientist", "2133", "IT business analysts, architects and systems designers", "related",
    "IT business analysts, architects and systems designers, where the SOC 2020 coding index puts data scientists who work in computing; data scientists in statistical work are coded with actuaries, economists and statisticians (2433) instead."],
  ["data-analyst", "3544", "Data analysts", "exact"],
  // business analysts and IT architects are in the same unit
  ["systems-analyst", "2133", "IT business analysts, architects and systems designers", "broader",
    "IT business analysts, architects and systems designers: business analysts in IT and IT architects are counted with systems analysts."],
  ["it-support", "3132", "IT user support technicians", "exact"],
  // web designers and UX/UI designers are one unit
  ["ux-designer", "2141", "Web design professionals", "broader",
    "Web design professionals design websites and apps: UX and UI designers are counted here with web designers and web producers."],
  // multimedia designers are counted too
  ["graphic-designer", "2142", "Graphic and multimedia designers", "broader",
    "Graphic and multimedia designers: multimedia designers are counted here too."],
  ["it-manager", "2132", "IT managers", "exact"],
  // IT, engineering and construction project managers are separate units
  ["project-manager", "2440", "Business and financial project management professionals", "related",
    "Business and financial project management professionals, including scrum masters; IT project managers (2131), engineering project managers (2127) and construction project managers (2455) are separate SOC units and not in these figures."],
  ["accountant", "2421", "Chartered and certified accountants", "exact",
    "Qualified (chartered and certified) accountants; accounts staff without the qualification are coded with book-keepers (4122)."],
  // payroll managers and wages clerks are counted too
  ["bookkeeper", "4122", "Book-keepers, payroll managers and wages clerks", "broader",
    "Book-keepers, payroll managers and wages clerks: payroll managers and wages clerks are counted here too."],
  // financial advisers are counted too
  ["financial-analyst", "2422", "Finance and investment analysts and advisers", "broader",
    "Finance and investment analysts and advisers: financial and investment advisers are counted here with analysts."],
  ["hr-specialist", "3571", "Human resources and industrial relations officers", "exact"],
  ["marketing-specialist", "3554", "Marketing associate professionals", "exact"],
  ["sales-representative", "3552", "Business sales executives", "exact"],
  // the minor group: call centre agents and customer service staff, plus a few small units
  ["customer-service", "721", "Customer Service Occupations", "broader",
    "Customer service occupations: call and contact centre occupations (7211) and other customer service occupations (7219), with telephonists, communication operators and market research interviewers."],
  // the ISCO anchor is secretaries; generic administrative assistants are coded to 4159
  ["administrative-assistant", "4215", "Personal assistants and other secretaries", "related",
    "Personal assistants, executive and virtual assistants and secretaries other than medical, legal and school secretaries; administrative and office assistants without secretarial work are coded to other administrative occupations (4159) instead."],
  ["receptionist", "4216", "Receptionists", "exact"],
  // the minor group: every registered nursing unit, midwives included
  ["registered-nurse", "223", "Nursing Professionals", "broader",
    "Nursing professionals: every registered nurse (community, specialist, mental health, children's, nurse practitioners and others), plus midwives."],
  // GPs and resident (junior) doctors; self-employed GP partners are outside ASHE
  ["doctor", "2211", "Generalist medical practitioners", "broader",
    "Generalist medical practitioners: salaried GPs and hospital resident (junior) doctors. GP partners who are self-employed are not employees, so ASHE doesn't count them."],
  ["pharmacist", "2251", "Pharmacists", "exact"],
  // the UK's registered laboratory profession is the biomedical scientist
  ["medical-technologist", "2113", "Biochemists and biomedical scientists", "broader",
    "Biochemists and biomedical scientists: medical laboratory scientists are coded here with biochemists, geneticists and research scientists; laboratory technicians are a separate unit (3111)."],
  ["physical-therapist", "2221", "Physiotherapists", "exact"],
  ["caregiver", "6135", "Care workers and home carers", "exact",
    "Senior care workers (6136) and nursing auxiliaries and assistants (6131) are separate SOC units and not in these figures."],
  ["secondary-teacher", "2313", "Secondary education teaching professionals", "exact"],
  ["primary-teacher", "2314", "Primary education teaching professionals", "exact"],
  ["university-lecturer", "2311", "Higher education teaching professionals", "exact"],
  ["civil-engineer", "2121", "Civil engineers", "exact"],
  ["mechanical-engineer", "2122", "Mechanical engineers", "exact"],
  ["electrical-engineer", "2123", "Electrical engineers", "exact"],
  ["electronics-engineer", "2124", "Electronics engineers", "exact"],
  ["architect", "2451", "Architects", "exact"],
  ["lawyer", "2412", "Solicitors and lawyers", "exact",
    "Solicitors and lawyers; barristers and judges are a separate SOC unit (2411), and self-employed barristers are outside ASHE."],
  ["electrician", "5241", "Electricians and electrical fitters", "exact"],
  // heating and ventilating installers are counted too
  ["plumber", "5315", "Plumbers & heating and ventilating installers and repairers", "broader",
    "Plumbers and heating and ventilating installers and repairers: heating engineers and ventilation installers are counted here too."],
  ["welder", "5213", "Welding trades", "exact"],
  ["carpenter", "5316", "Carpenters and joiners", "exact"],
  // auto electricians are counted too
  ["motor-mechanic", "5231", "Vehicle technicians, mechanics and electricians", "broader",
    "Vehicle technicians, mechanics and electricians: vehicle electricians are counted here with mechanics."],
  ["truck-driver", "8211", "Large goods vehicle drivers", "exact",
    "Delivery drivers and couriers (8214) are a separate SOC unit and not in these figures."],
  ["cook", "5435", "Cooks", "exact", "Chefs are a separate SOC unit (5434) and not in these figures."],
  ["waiter", "9264", "Waiters and waitresses", "exact"],
  ["cashier", "7112", "Retail cashiers and check-out operators", "exact"],
  ["shop-salesperson", "7111", "Sales and retail assistants", "exact"],
  ["security-guard", "9231", "Security guards and related occupations", "exact"],
  ["cleaner", "9223", "Cleaners and domestics", "exact"],
];

/** The columns read, by their header in the table; percentiles are numbers in the header row. */
const MEASURES = { median: "Median", mean: "Mean", p10: 10, p25: 25, p75: 75, p90: 90 };
const NAMES = { median: "median", mean: "mean", p10: "10th percentile", p25: "25th percentile", p75: "75th percentile", p90: "90th percentile" };

/** "a", "a and b", "a, b and c". */
const list = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** ONS's own quality bands (the key in every Table 14 file). CV ≤ 5% is "precise" and needs no flag. */
const BANDS = [
  [5, 10, "reasonably precise (coefficient of variation 5–10%)"],
  [10, 20, "less precise, which ONS calls acceptable (coefficient of variation 10–20%)"],
];

/** A cell as published: a number, or why there is none. Anything else is a format change. */
function cell(v, where) {
  if (typeof v === "number" && Number.isFinite(v)) return { value: v };
  const s = typeof v === "string" ? v.trim() : v;
  if (s === "x") return { missing: "suppressed as unreliable (CV over 20%)" };
  if (s === "..") return { missing: "suppressed as disclosive" };
  if (s === ":" || s === null || s === "") return { missing: "not applicable" };
  if (s === "-") return { missing: "nil or negligible" };
  throw new Error(`${where}: unexpected cell ${JSON.stringify(v)}`);
}

/** The newest edition's URI (or EDITION's), from the dataset page's JSON. */
function pickEdition(page) {
  const editions = (page.datasets ?? [])
    .map((d) => /\/(\d{4})(provisional|revised)$/.exec(d.uri ?? ""))
    .filter(Boolean)
    .map((m) => ({ uri: m.input, id: m[1] + m[2], year: Number(m[1]), revised: m[2] === "revised" }));
  if (!editions.length) throw new Error(`${PAGE}: no editions listed`);
  if (EDITION) {
    const pinned = editions.find((e) => e.id === EDITION);
    if (!pinned) throw new Error(`edition ${EDITION} is not on the dataset page (it lists ${editions.map((e) => e.id).join(", ")})`);
    return pinned;
  }
  return editions.sort((a, b) => b.year - a.year || Number(b.revised) - Number(a.revised))[0];
}

/** A UTC instant as the date it was in London (ONS publishes at 07:00 UK time). */
const londonDate = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", dateStyle: "short" }).format(new Date(iso));

/** One Full-Time sheet as rows by code, with the header checked. */
function readSheet(rows, { file, cv }) {
  const title = String(rows[0]?.[0] ?? "");
  const kind = cv ? /Coefficients of variation for Annual pay - Gross/ : /^Table 14\s*\.7a\s+Annual pay - Gross \(£\)/;
  if (!kind.test(title) || !/full-time employee jobs/i.test(title) || !/United Kingdom/.test(title))
    throw new Error(`${file}: unexpected title "${title}"`);
  const h = rows.findIndex((r) => r?.[0] === "Description" && r?.[1] === "Code");
  if (h < 0) throw new Error(`${file}: no Description/Code header row`);
  const header = rows[h];
  if (header[2] !== "(thousand)" || !/Number/.test(String(rows[h - 2]?.[2]))) throw new Error(`${file}: the third column isn't the number of jobs (thousand)`);
  const columns = {};
  for (const [measure, label] of Object.entries(MEASURES)) {
    const at = header.indexOf(label);
    if (at < 0) throw new Error(`${file}: no ${label} column`);
    columns[measure] = at;
  }
  const byCode = new Map();
  for (const r of rows.slice(h + 1)) {
    const code = typeof r?.[1] === "string" ? r[1].replace(/^'/, "").trim() : "";
    if (!/^\d{1,4}$/.test(code)) continue;
    if (byCode.has(code)) throw new Error(`${file}: code ${code} appears twice`);
    byCode.set(code, { title: String(r[0]).trim(), row: r });
  }
  if (byCode.size < 400) throw new Error(`${file}: only ${byCode.size} occupation rows`);
  return { columns, byCode };
}

export async function collect({ retrieved }) {
  const pageUrl = ONS + PAGE;
  const page = await download(pageUrl + "/data", { as: "json" });
  const edition = pickEdition(page);
  const editionPage = await download(ONS + edition.uri + "/data", { as: "json" });
  const file = editionPage.downloads?.[0]?.file;
  if (!file || editionPage.downloads.length !== 1 || !/\.zip$/.test(file)) throw new Error(`${edition.uri}: expected one zip download, got ${JSON.stringify(editionPage.downloads)}`);
  const zipUrl = `${ONS}/file?uri=${edition.uri}/${file}`;

  // The edition's own releaseDate is a stale copy; the dataset page carries the release's date.
  const published = londonDate(page.description?.releaseDate);
  if (!(published >= `${edition.year}-04-06`)) throw new Error(`release date ${published} is before the ${edition.year} edition could exist`);

  const files = unzip(await download(zipUrl));
  const find = (re) => {
    const names = [...files.keys()].filter((k) => re.test(k));
    if (names.length !== 1) throw new Error(`${file}: expected one file matching ${re}, found ${names.length}`);
    return names[0];
  };
  const pay = find(new RegExp(`Table 14\\.7a\\s+Annual pay - Gross ${edition.year}\\.xlsx$`));
  const cvs = find(new RegExp(`Table 14\\.7b\\s+Annual pay - Gross ${edition.year} CV\\.xlsx$`));
  const sheetOf = (name) => {
    const sheet = workbook(files.get(name)()).get(SHEET);
    if (!sheet) throw new Error(`${name}: no "${SHEET}" sheet`);
    return sheet();
  };
  const table = readSheet(sheetOf(pay), { file: pay, cv: false });
  const quality = readSheet(sheetOf(cvs), { file: cvs, cv: true });

  const records = [];
  /** What ONS left out, once per code (two occupations can share one). */
  const omitted = new Map();
  for (const [occupation, code, title, match, matchNote] of OCCUPATIONS) {
    const found = table.byCode.get(code);
    if (!found) throw new Error(`${pay}: no SOC ${code} (${title})`);
    if (found.title !== title) throw new Error(`${pay}: SOC ${code} is now "${found.title}", not "${title}"; re-check the mapping`);
    const cv = quality.byCode.get(code);
    if (!cv || cv.title !== title) throw new Error(`${cvs}: SOC ${code} missing or retitled`);
    const at = `${pay}, ${code}`;

    const values = {};
    const bands = new Map();
    const missing = new Map();
    for (const [measure, column] of Object.entries(table.columns)) {
      const v = cell(found.row[column], `${at} ${measure}`);
      if (v.missing) {
        missing.set(v.missing, [...(missing.get(v.missing) ?? []), NAMES[measure]]);
        continue;
      }
      const c = cell(cv.row[quality.columns[measure]], `${cvs}, ${code} ${measure}`);
      if (c.missing) throw new Error(`${cvs}: SOC ${code} has a ${measure} but no coefficient of variation for it`);
      if (c.value > 20) throw new Error(`${cvs}: SOC ${code} ${measure} has CV ${c.value}%, which ONS would have suppressed`);
      values[measure] = v.value;
      const band = BANDS.find(([low, high]) => c.value > low && c.value <= high);
      if (band) bands.set(band[2], [...(bands.get(band[2]) ?? []), NAMES[measure]]);
    }
    if (missing.size)
      omitted.set(code, `${title} (${code}): ${[...missing].map(([why, measures]) => `the ${list(measures)} ${measures.length > 1 ? "are" : "is"} ${why}`).join("; ")}; ${Object.keys(values).length ? "left out here" : "so there is no record"}.`);
    if (Object.keys(values).length === 0) continue;
    const jobs = cell(found.row[2], `${at} jobs`);
    const flags = [...bands].map(([words, measures]) => `${list(measures).replace(/^./, (c) => c.toUpperCase())}: ${words}.`);
    records.push({
      occupation,
      source: `ons-ashe-t14-${edition.id}`,
      code: { code, title },
      match,
      ...(matchNote ? { matchNote } : {}),
      area: { level: "national", code: "GB", name: "United Kingdom" },
      industry: null,
      definition: DEFINITION,
      per: "year",
      values,
      ...(jobs.value ? { count: { n: Math.round(jobs.value * 1000), of: "employment" } } : {}),
      flags,
    });
  }

  // Corrections ONS posts on the page that name an occupation used here.
  const codes = new Set(OCCUPATIONS.map(([, code]) => code));
  const alerts = (page.alerts ?? [])
    .filter((a) => [...String(a.markdown).matchAll(/\b\d{3,4}\b/g)].some((m) => codes.has(m[0])))
    .map((a) => `ONS correction (${londonDate(a.date)}): ${String(a.markdown).trim()}`);

  const label = `${edition.year} ${edition.revised ? "revised" : "provisional"}`;
  const source = {
    id: `ons-ashe-t14-${edition.id}`,
    title: `${page.description?.title ?? "Earnings and hours worked, occupation by four-digit SOC: ASHE Table 14"} (${label})`,
    publisher: "Office for National Statistics",
    url: pageUrl,
    data: [`${ONS}${edition.uri}/data`, zipUrl],
    licence: "Open Government Licence v3.0",
    licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    attribution: `Source: Office for National Statistics, Annual Survey of Hours and Earnings ${label}, Table 14.7a. Contains public sector information licensed under the Open Government Licence v3.0.`,
    period: `${edition.year}-04`,
    published,
    retrieved,
    classification: "SOC 2020 (UK Standard Occupational Classification 2020), unit groups (four digits) and, where marked, minor groups (three digits)",
    definitions: [
      {
        id: DEFINITION,
        says:
          "Gross annual pay from the job for the tax year that ended on 5 April, before deductions for income tax, National Insurance, pension and voluntary deductions: basic pay, overtime, shift premium, and bonus, incentive, profit-sharing and commission payments. Expenses, pay from previous jobs and benefits in kind (company cars, health insurance) are left out.",
        includes: "total-cash",
        bonuses: true,
        overtime: true,
        who: "Full-time employee jobs in the United Kingdom (more than 30 paid hours a week, or 25 or more for teaching professions), on adult rates of pay, in the same job for more than a year; the self-employed are not covered.",
      },
    ],
    notes: [
      ...(edition.revised ? [] : [`Estimates for ${edition.year} are provisional: ONS revises them in the following year's release.`]),
      `"April ${edition.year}" is the survey's reference date; the annual pay is for the tax year ended 5 April ${edition.year}.`,
      "ASHE is a 1% sample of jobs from HM Revenue and Customs' PAYE records, weighted to Labour Force Survey totals; it counts jobs, not people, and leaves out the self-employed.",
      "ONS prefers the median as the measure of typical pay; the mean is pulled up by a few very high earners.",
      "Estimates with a coefficient of variation over 20% are suppressed by ONS (shown as x), as are disclosive ones; they are left out here, never filled. Each record's flags give ONS's precision band for figures with a coefficient of variation over 5%; ONS says the true value is likely within about twice the coefficient of variation either side.",
      "The number of jobs is, in ONS's words, for indicative purposes only and not an accurate estimate of employee job counts.",
      "The annual-pay definition is paraphrased from the ASHE questionnaire (question 6a, as worded in the 2025 questionnaire, the latest ONS publishes) and the notes in Table 14.",
      "ONS says the way ASHE captures bonuses is one likely reason its figures have diverged from other earnings sources since 2020.",
      ...alerts,
      ...omitted.values(),
    ],
  };
  return { sources: [source], records };
}
