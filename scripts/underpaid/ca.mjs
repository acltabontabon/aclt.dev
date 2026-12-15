// Canada: the wages Job Bank publishes, from Employment and Social
// Development Canada's "Wages" dataset on open.canada.ca (Open Government
// Licence – Canada). One CSV per yearly edition: every NOC 2021 unit group
// (5 digit) for Canada, each province and territory and each economic region,
// with a low, median and high wage, an average and the two quartiles, and the
// data source and reference period behind each row.
//
// Job Bank compiles each row from "the best source of data available for an
// occupation within a given region": mostly Statistics Canada's Labour Force
// Survey (two calendar years pooled), otherwise Small Area Estimation, ESDC's
// Employment Insurance survey data, the 2021 Census or administrative data.
// Those measure different things (the Census counts self-employment income,
// for one), so only rows whose source is the Labour Force Survey *for that
// area itself* are read: "LFS … CAN" for Canada, "LFS … PR" for a province.
// Rows from other sources, rows borrowed from another area ("LFS … ATL", a
// national figure in a provincial row), and the territories (Job Bank: "the
// Labour Force Survey's samples do not account for the three Territories")
// are left out. Economic regions are too fine and are skipped.
//
// Measures: Job Bank says its low wage corresponds to the 10th percentile and
// its high wage to the 90th only "in most cases" (and it raises its wages to
// the current minimum wage), so low and high are not stored as p10/p90. The
// median, the average (mean) and the first and third quartiles (p25, p75) are
// stored as published. Blank cells are suppressed values and are never filled.
//
// A new edition: the adapter asks open.canada.ca's CKAN API for the dataset and
// reads the newest "<year> Wages" CSV, so a new year is picked up as is, unless
// the columns, the source labels or a unit group's title change: then it stops
// with a message. Check the table below against the new file and the NOC 2021
// pages and run `node scripts/salaries.mjs CA`. To pin an edition, set EDITION
// to its year.
import { csv, download } from "./xlsx.mjs";

const EDITION = null; // e.g. 2026; null = the newest "<year> Wages" resource
const DATASET = "adad580f-76b0-4502-bd05-20c125de9116";
const PAGE = `https://open.canada.ca/data/en/dataset/${DATASET}`;
const API = `https://open.canada.ca/data/en/api/3/action/package_show?id=${DATASET}`;
const METHODOLOGY = "https://www.jobbank.gc.ca/trend-analysis/search-wages/wage-methodology";
const LICENCE = "https://open.canada.ca/en/open-government-licence-canada";
const DEFINITION = "lfs-wages";

/** The areas read: Canada and the ten provinces, by the file's `prov` and economic-region code. */
const AREAS = [
  ["NAT", "ER00", "CAN", { level: "national", code: "CA", name: "Canada" }],
  ["NL", "ER10", "PR", { level: "region", code: "CA-NL", name: "Newfoundland and Labrador" }],
  ["PEI", "ER1110", "PR", { level: "region", code: "CA-PE", name: "Prince Edward Island" }],
  ["NS", "ER12", "PR", { level: "region", code: "CA-NS", name: "Nova Scotia" }],
  ["NB", "ER13", "PR", { level: "region", code: "CA-NB", name: "New Brunswick" }],
  ["QC", "ER24", "PR", { level: "region", code: "CA-QC", name: "Quebec" }],
  ["ON", "ER35", "PR", { level: "region", code: "CA-ON", name: "Ontario" }],
  ["MB", "ER46", "PR", { level: "region", code: "CA-MB", name: "Manitoba" }],
  ["SK", "ER47", "PR", { level: "region", code: "CA-SK", name: "Saskatchewan" }],
  ["AB", "ER48", "PR", { level: "region", code: "CA-AB", name: "Alberta" }],
  ["BC", "ER59", "PR", { level: "region", code: "CA-BC", name: "British Columbia" }],
];
/** Territories and economic regions: present in the file, deliberately not read. */
const SKIPPED_PROVS = new Set(["YK", "NWT", "NU"]);

/**
 * Occupation id → NOC 2021 unit group and its title as the file prints it, and
 * how well it matches. Contents checked against the NOC 2021 V1.0 illustrative
 * examples and all-examples lists (Statistics Canada).
 *
 * Left out on purpose:
 *   doctor             31102 is published as an annual figure from a CIHI/CMA custom
 *                      tabulation that Job Bank doesn't define, not from the LFS
 *   data-analyst       NOC scatters data analysts over 21223, 21221, 21211 and 41402
 *   project-manager    no NOC group for project managers (IT project managers sit in 21222)
 *   product-manager    NOC lists "product manager" under 60010 corporate sales managers
 *                      and 11202 marketing; neither is the job
 */
const OCCUPATIONS = [
  // NOC splits software work: architects and software engineers are 21231, a separate, better-paid group
  ["software-developer", "21232", "Software developers and programmers", "related",
    "Software developers and programmers; NOC counts software engineers, designers and architects separately (21231, Software engineers and designers)."],
  ["web-developer", "21234", "Web developers and programmers", "exact"],
  ["qa-tester", "22222", "Information systems testing technicians", "exact"],
  // no NOC group for systems administrators; network system administrators are filed here
  ["systems-administrator", "22220", "Computer network and web technicians", "related",
    "Network and LAN administrators, network system administrators, data centre operators and web technicians; NOC has no group of its own for systems administrators."],
  // network administrators are here; engineers of network hardware are 21311
  ["network-engineer", "22220", "Computer network and web technicians", "related",
    "Network administrators and technicians, data centre operators and web technicians; network engineers who design communications hardware are counted with computer engineers (21311)."],
  // also database analysts, data administrators, data warehouse analysts, database architects
  ["database-administrator", "21223", "Database analysts and data administrators", "broader",
    "Database administrators with database analysts, data administrators, data warehouse analysts and database architects."],
  ["security-analyst", "21220", "Cybersecurity specialists", "exact"],
  ["data-scientist", "21211", "Data scientists", "exact"],
  // also IT consultants, IS quality assurance analysts, systems auditors, IT project managers
  ["systems-analyst", "21222", "Information systems specialists", "broader",
    "Computer systems analysts with IT consultants, information systems quality assurance analysts, systems auditors and IT project managers."],
  ["it-support", "22221", "User support technicians", "exact"],
  // NOC files user experience designers with graphic designers, not web designers (21233)
  ["ux-designer", "52120", "Graphic designers and illustrators", "broader",
    "NOC counts user experience designers here, with graphic designers, illustrators and animators; web designers are a separate group (21233)."],
  // also illustrators and animators
  ["graphic-designer", "52120", "Graphic designers and illustrators", "broader",
    "Graphic designers with illustrators, cartoonists and animators."],
  ["it-manager", "20012", "Computer and information systems managers", "exact"],
  ["accountant", "11100", "Financial auditors and accountants", "exact"],
  // also accounting technicians
  ["bookkeeper", "12200", "Accounting technicians and bookkeepers", "broader",
    "Bookkeepers with accounting technicians; accounting clerks and payroll administrators are separate groups (14200, 13102)."],
  ["financial-analyst", "11101", "Financial and investment analysts", "exact"],
  ["hr-specialist", "11200", "Human resources professionals", "exact"],
  // also advertising, communications and public relations
  ["marketing-specialist", "11202", "Professional occupations in advertising, marketing and public relations", "broader",
    "Marketing specialists with advertising, communications and public relations professionals."],
  // wholesale, non-technical only: technical sales specialists are 62100
  ["sales-representative", "64101", "Sales and account representatives - wholesale trade (non-technical)", "related",
    "Wholesale sales and account representatives selling non-technical goods and services; technical sales specialists are a separate group (62100)."],
  // contact centre agents, with information and complaints clerks; bank customer service is 64400
  ["customer-service", "64409", "Other customer and information services representatives", "broader",
    "Contact centre and customer service representatives with information, enquiries and complaints clerks; those at financial institutions are a separate group (64400)."],
  ["administrative-assistant", "13110", "Administrative assistants", "exact"],
  // also switchboard and telephone operators, appointment clerks
  ["receptionist", "14101", "Receptionists", "broader",
    "Receptionists with switchboard and telephone operators and appointment clerks."],
  ["registered-nurse", "31301", "Registered nurses and registered psychiatric nurses", "exact"],
  ["pharmacist", "31120", "Pharmacists", "exact"],
  ["medical-technologist", "32120", "Medical laboratory technologists", "exact"],
  ["physical-therapist", "31202", "Physiotherapists", "exact"],
  ["caregiver", "44101", "Home support workers, caregivers and related occupations", "exact"],
  ["secondary-teacher", "41220", "Secondary school teachers", "exact"],
  // also kindergarten teachers
  ["primary-teacher", "41221", "Elementary school and kindergarten teachers", "broader",
    "Elementary school teachers with kindergarten teachers."],
  ["university-lecturer", "41200", "University professors and lecturers", "exact"],
  ["civil-engineer", "21300", "Civil engineers", "exact"],
  ["mechanical-engineer", "21301", "Mechanical engineers", "exact"],
  // electrical and electronics engineers are one group
  ["electrical-engineer", "21310", "Electrical and electronics engineers", "broader",
    "Electrical and electronics engineers, counted together."],
  ["electronics-engineer", "21310", "Electrical and electronics engineers", "broader",
    "Electronics and electrical engineers, counted together."],
  ["architect", "21200", "Architects", "exact"],
  // also Quebec notaries
  ["lawyer", "41101", "Lawyers and Quebec notaries", "broader", "Lawyers with Quebec notaries."],
  ["electrician", "72200", "Electricians (except industrial and power system)", "exact"],
  ["plumber", "72300", "Plumbers", "exact"],
  // also brazing, soldering and welding machine operators
  ["welder", "72106", "Welders and related machine operators", "broader",
    "Welders with brazing, soldering and welding machine operators."],
  ["carpenter", "72310", "Carpenters", "exact"],
  // also truck and bus mechanics and repairers in vehicle manufacturing
  ["motor-mechanic", "72410", "Automotive service technicians, truck and bus mechanics and mechanical repairers", "broader",
    "Automotive service technicians with truck and bus mechanics and mechanical repairers in motor vehicle manufacturing."],
  ["truck-driver", "73300", "Transport truck drivers", "exact"],
  ["cook", "63200", "Cooks", "exact"],
  ["waiter", "65200", "Food and beverage servers", "exact"],
  ["cashier", "65100", "Cashiers", "exact"],
  // also visual merchandisers, car and other retail salespeople
  ["shop-salesperson", "64100", "Retail salespersons and visual merchandisers", "broader",
    "Retail salespersons with visual merchandisers and display designers."],
  // also private investigators, bodyguards, screening officers
  ["security-guard", "64410", "Security guards and related security service occupations", "broader",
    "Security guards with private investigators, bodyguards, armoured car guards and screening officers."],
  // janitors and heavy-duty cleaners are 65312
  ["cleaner", "65310", "Light duty cleaners", "exact"],
];

/** The columns read, by their header in the file. */
const COLUMNS = {
  noc: "NOC_CNP",
  title: "NOC_Title_eng",
  prov: "prov",
  er: "ER_Code_Code_RE",
  low: "Low_Wage_Salaire_Minium",
  median: "Median_Wage_Salaire_Median",
  high: "High_Wage_Salaire_Maximal",
  mean: "Average_Wage_Salaire_Moyen",
  q1: "Quartile1_Wage_Salaire_Quartile1",
  q3: "Quartile3_Wage_Salaire_Quartile3",
  source: "Source2026_NHQ",
  sourceName: "Data_Source_E",
  period: "Reference_Period",
  revised: "Revision_Date_Date_revision",
  annual: "Annual_Wage_Flag_Salaire_annuel",
};

/** Every data-source label the file uses, so a new one stops the run instead of being misread. */
const KNOWN_SOURCES = [
  /^LFS \d{4}-\d{2} (CAN|PR|ER|ATL) NOC5$/,
  /^SAE \d{4} (CAN|PR|ER) NOC5$/,
  /^EI \d{4}-\d{2} (CAN|PR|ER) NOC5$/,
  /^Census \d{4} (CAN|PR|ER) NOC5$/,
  /^CIHI \d{4}-\d{2}$/,
  /^JUDGE( PR)? \d{4}( NOC5)?$/,
  /^Yukon \d{4}-\d{2}$/,
  /^N\/A$/,
];
const LFS = /^LFS \d{4}-\d{2} (CAN|PR) NOC5$/;

const MIN_WAGE_FLAG =
  "The median equals Job Bank's low wage here. Job Bank adjusts its wages to the current provincial minimum wage, so this may be the minimum wage rather than the median observed in the survey.";

/** The newest (or pinned) "<year> Wages" CSV resource of the dataset. */
async function edition() {
  const pkg = await download(API, { as: "json" });
  if (!pkg?.success || !Array.isArray(pkg.result?.resources)) throw new Error("open.canada.ca: unexpected package_show response");
  const editions = pkg.result.resources
    .map((r) => ({ r, year: Number(/^(\d{4}) Wages$/.exec(String(r.name_translated?.en ?? r.name ?? "").trim())?.[1]) }))
    .filter((e) => e.year && String(e.r.format).toUpperCase() === "CSV")
    .sort((a, b) => b.year - a.year);
  const chosen = EDITION ? editions.find((e) => e.year === EDITION) : editions[0];
  if (!chosen) throw new Error(`open.canada.ca: no "${EDITION ?? "<year>"} Wages" CSV in dataset ${DATASET}`);
  if (pkg.result.license_id !== "ca-ogl-lgo") throw new Error(`the dataset's licence is now ${pkg.result.license_id}, not the Open Government Licence – Canada`);
  return { year: chosen.year, url: chosen.r.url, name: String(chosen.r.name_translated?.en ?? chosen.r.name).trim() };
}

/** UTF-8 (with or without BOM) when it is valid UTF-8, otherwise Windows-1252. */
function text(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

/** A published figure, or undefined where the cell is blank (suppressed). */
function figure(cell, where) {
  const s = (cell ?? "").trim();
  if (s === "" || s === "NA") return undefined;
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`${where}: unexpected value "${s}"`);
  const x = Number(s);
  if (!(x > 0)) throw new Error(`${where}: unexpected value "${s}"`);
  return x;
}

export async function collect({ retrieved }) {
  const ed = await edition();
  const rows = csv(text(await download(ed.url)));
  const header = rows[0]?.map((h) => h.trim()) ?? [];
  const col = {};
  for (const [key, name] of Object.entries(COLUMNS)) {
    // the source column carries the edition's year in its name (Source2026_NHQ)
    const i = key === "source" ? header.findIndex((h) => /^Source\d{4}_NHQ$/.test(h)) : header.indexOf(name);
    if (i < 0) throw new Error(`${ed.name}: no column ${name}`);
    col[key] = i;
  }

  const byKey = new Map();
  for (const row of rows.slice(1)) {
    if (row.length === 1 && row[0] === "") continue;
    if (row.length !== header.length) throw new Error(`${ed.name}: a row has ${row.length} cells, the header ${header.length}`);
    const label = row[col.source].trim();
    if (!KNOWN_SOURCES.some((rx) => rx.test(label))) throw new Error(`${ed.name}: unknown data source "${label}" (${row[col.noc]}, ${row[col.prov]})`);
    byKey.set(`${row[col.noc]}|${row[col.prov]}|${row[col.er]}`, row);
  }
  for (const prov of SKIPPED_PROVS) if (![...byKey.keys()].some((k) => k.split("|")[1] === prov)) throw new Error(`${ed.name}: no rows for ${prov}; has the area coding changed?`);

  const periods = new Set();
  const revised = new Set();
  const records = [];
  for (const [id, code, title, match, matchNote] of OCCUPATIONS) {
    const national = byKey.get(`NOC_${code}|NAT|ER00`);
    if (!national) throw new Error(`${ed.name}: no national row for NOC ${code}`);
    if (national[col.title].trim() !== title) throw new Error(`${ed.name}: NOC ${code} is now titled "${national[col.title].trim()}", not "${title}"`);
    for (const [prov, er, scope, area] of AREAS) {
      const row = byKey.get(`NOC_${code}|${prov}|${er}`);
      if (!row) throw new Error(`${ed.name}: no ${area.name} row for NOC ${code}`);
      const label = row[col.source].trim();
      // only the area's own Labour Force Survey figure
      if (!LFS.test(label) || label.split(" ")[2] !== scope) continue;
      if (row[col.sourceName].trim() !== "Labour Force Survey") throw new Error(`${ed.name}: ${label} is described as "${row[col.sourceName]}"`);
      const where = `NOC ${code}, ${area.name}`;
      const low = figure(row[col.low], where);
      const values = {
        mean: figure(row[col.mean], where),
        p25: figure(row[col.q1], where),
        median: figure(row[col.median], where),
        p75: figure(row[col.q3], where),
      };
      for (const k of Object.keys(values)) if (values[k] === undefined) delete values[k];
      if (values.median === undefined) continue; // suppressed: the file points to another area instead
      figure(row[col.high], where); // read only to check it is a number
      const annual = row[col.annual].trim();
      if (annual !== "0" && annual !== "1") throw new Error(`${where}: unexpected annual flag "${annual}"`);
      periods.add(row[col.period].trim());
      revised.add(row[col.revised].trim());
      records.push({
        occupation: id,
        source: `jobbank-wages-${ed.year}`,
        code: { code, title },
        match,
        ...(matchNote ? { matchNote } : {}),
        area,
        industry: null,
        definition: DEFINITION,
        per: annual === "1" ? "year" : "hour",
        values,
        flags: low !== undefined && low === values.median ? [MIN_WAGE_FLAG] : [],
      });
    }
  }
  if (!records.length) throw new Error(`${ed.name}: nothing read`);
  if (periods.size !== 1) throw new Error(`${ed.name}: the Labour Force Survey rows have several reference periods (${[...periods].join(", ")})`);
  if (revised.size !== 1) throw new Error(`${ed.name}: several revision dates (${[...revised].join(", ")})`);
  const [period] = periods;
  const span = /^(\d{4})-(\d{4})$/.exec(period);
  if (!span) throw new Error(`${ed.name}: unexpected reference period "${period}"`);
  const [published] = revised;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(published)) throw new Error(`${ed.name}: unexpected revision date "${published}"`);

  const source = {
    id: `jobbank-wages-${ed.year}`,
    title: `${ed.name} (Job Bank)`,
    publisher: "Employment and Social Development Canada (Job Bank)",
    url: PAGE,
    data: [API, ed.url],
    licence: "Open Government Licence – Canada",
    licenceUrl: LICENCE,
    attribution: "Contains information licensed under the Open Government Licence – Canada.",
    period: span[2],
    published,
    retrieved,
    classification: "NOC 2021 Version 1.0 (National Occupational Classification), unit groups",
    definitions: [
      {
        id: DEFINITION,
        says: `Wages paid to employees in the occupation, whatever their industry, from Statistics Canada's Labour Force Survey for ${span[1]} and ${span[2]} pooled, as compiled by Job Bank. In Job Bank's words, Labour Force Survey wages "include tips and commissions, before taxes and other deductions"; weekly, bi-weekly or annual pay is converted to an hourly rate by dividing a year of it by the usual hours worked in a year. Non-wage benefits are not included.`,
        includes: "gross-cash",
        bonuses: true,
        overtime: false,
        who: "Employees in the provinces (the Labour Force Survey's sample leaves out the territories, First Nations reserves and some remote regions); the self-employed are not counted.",
      },
    ],
    notes: [
      `Job Bank compiles each occupation and area from "the best source of data available" (the Labour Force Survey first, then Small Area Estimation, Employment Insurance survey data, the 2021 Census or administrative data). Only figures that come from the Labour Force Survey for that area itself are used here; the others measure different things and are left out, as are the territories and economic regions.`,
      `The Labour Force Survey figures pool the ${span[1]} and ${span[2]} calendar years ("We use two years of data to guarantee data quality"); the period is given as ${span[2]}. The ${ed.year} edition was published ${published}.`,
      "Job Bank also publishes a low and a high wage, which correspond to the 10th and 90th percentiles only \"in most cases\"; they are not stored as percentiles. The mean, the quartiles (p25, p75) and the median are as published.",
      "Job Bank adjusts its wages periodically to the current provincial or territorial minimum wage, so low-paid occupations can show the minimum wage as their median and quartiles (flagged where the median equals the low wage). The average is not adjusted and can sit below them.",
      "Wages do not account for years of experience. Job Bank's methodology gives a snapshot and \"has not been built to support trend analysis\": editions shouldn't be compared as a time series.",
      "Statistics Canada's Labour Force Survey documentation adds that its wages include bonuses and exclude overtime; statcan.gc.ca refused this script's requests, so that part was not re-read from the source.",
      `Blank cells are figures Job Bank does not publish "due to data limitations"; they are left out, never filled. Methodology: ${METHODOLOGY}`,
    ],
  };
  return { sources: [source], records };
}
