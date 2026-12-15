// Singapore: the Ministry of Manpower's Occupational Wage Survey, as the
// "Resident Occupational Wages" datasets MOM publishes on data.gov.sg (CSV,
// Singapore Open Data Licence). The same figures are in MOM's own
// "Occupational Wage <year> Statistical Tables" (Table 4) on stats.mom.gov.sg,
// but that copy is under MOM's website terms, which reserve reuse; the
// data.gov.sg copy's licence is explicit, so it is the one read here.
//
// Two datasets: all industries, and by industry (the 14 industry groups of
// Table 4.1–4.14). Each gives the 25th percentile, median and 75th percentile
// of monthly basic and gross wages for full-time resident employees. An
// occupation or industry that doesn't meet MOM's publication criteria is
// simply absent; nothing is suppressed cell by cell.
//
// The CSVs carry titles only (lower case), not SSOC codes: the codes below are
// SSOC 2024 as printed beside the same titles in MOM's Table 4, checked once
// by hand, and rows are found by title.
//
// A new edition: MOM has so far replaced each dataset in place (same id, the
// title's "June <year>" moves on). When it does, this adapter stops with a
// message; bump EDITION (period, MOM's release date, dataset ids if they
// changed), re-check the titles and codes below against the new Table 4
// (https://stats.mom.gov.sg, Occupational Wages), and run
// `node scripts/salaries.mjs SG`.
import { csv, download } from "./xlsx.mjs";

const EDITION = {
  /** The survey's reference month. */
  period: "2025-06",
  /** When MOM released the 2025 tables ("Released on: 30 June 2026", stats.mom.gov.sg). */
  released: "2026-06-30",
  all: "d_9917e751f7498502f70052a940a3f312", // Resident Occupational Wages, June 2025
  industry: "d_523d376ff1d501a338add925f3313fd1", // Resident Occupational Wages by Industry, June 2025
};

const API = "https://api-open.data.gov.sg/v1/public/api/datasets";
const META = "https://api-production.data.gov.sg/v2/public/api/datasets";
const LICENCE = "https://data.gov.sg/open-data-licence";
/** The CSVs' columns, in order (MOM's own: gross 75/50/25, then basic 75/50/25). */
const WAGES = ["mthly_gross_wage_75_pctile", "mthly_gross_wage_50_pctile", "mthly_gross_wage_25_pctile", "mthly_basic_wage_75_pctile", "mthly_basic_wage_50_pctile", "mthly_basic_wage_25_pctile"];
const COLUMNS_ALL = ["year", "occ_desc", ...WAGES];
const COLUMNS_INDUSTRY = ["year", "occ_desc", "ind", ...WAGES];

/**
 * Occupation id → SSOC 2024 code and title as MOM publishes it, and how well
 * it matches. Candidates left out on purpose:
 *   product-manager    no SSOC occupation published for it
 *   secondary-teacher  not published: the survey covers private-sector establishments only,
 *   primary-teacher    and MOM publishes no primary or secondary school teacher
 */
const OCCUPATIONS = [
  ["software-developer", "25121", "Software developer", "exact"],
  // a combined title
  ["web-developer", "25122", "Web/Mobile applications developer", "broader",
    "Developers of web and mobile applications: mobile app developers are counted here too."],
  // QA of ICT systems generally, software testing included
  ["qa-tester", "25151", "ICT quality assurance specialist", "broader",
    "ICT quality assurance specialists test and assure the quality of ICT systems, software testers among them."],
  // network and server administrators share it
  ["systems-administrator", "25220", "Network/Server/Applications/Computer systems administrator", "broader",
    "One category for network, server, applications and computer systems administrators."],
  // a combined title
  ["database-administrator", "25211", "Data/Database administrator", "broader",
    "Data administrators and database administrators, counted together."],
  // no network engineer is published; network administrators are in the combined administrators' category
  ["network-engineer", "25220", "Network/Server/Applications/Computer systems administrator", "related",
    "MOM publishes no network engineer: this is the combined category for network, server, applications and computer systems administrators."],
  // one part of information security: monitoring and incident response
  ["security-analyst", "25243", "Security operations specialist", "related",
    "Security operations specialists, who monitor and respond to security incidents; MOM publishes no general information security analyst, and cybersecurity architects are a separate category."],
  ["data-scientist", "21222", "Data scientist", "exact"],
  // a combined title
  ["data-analyst", "21231", "Statistical officer/Data analyst", "broader",
    "Statistical officers and data analysts, counted together."],
  // a combined title
  ["systems-analyst", "25111", "Systems designer/analyst", "broader",
    "Systems designers and systems analysts, counted together; business analysts are a separate category (25112)."],
  ["it-support", "35123", "IT support technician", "exact"],
  ["ux-designer", "25124", "Interaction designer", "exact"],
  ["graphic-designer", "21661", "Graphic designer", "exact"],
  // SSOC splits ICT managers four ways
  ["it-manager", "13304", "ICT service manager", "related",
    "ICT service managers; software and applications managers, network and infrastructure managers, and CIOs/CTOs are separate categories."],
  // project managers outside business and finance are coded with their function's managers
  ["project-manager", "24213", "Business/Financial project management professional", "related",
    "Project management professionals in business and finance; construction and other functional project managers are coded under those managers."],
  ["accountant", "24111", "Accountant (excluding tax accountant)", "exact"],
  ["bookkeeper", "43111", "Bookkeeper", "exact"],
  ["financial-analyst", "24131", "Financial analyst", "exact"],
  ["hr-specialist", "24233", "Personnel/Human resource officer", "exact"],
  // SSOC splits marketing professionals by what they do
  ["marketing-specialist", "24313", "Marketing strategy/planning professional", "related",
    "Marketing strategy and planning professionals; digital marketing, market research and advertising professionals are separate categories."],
  // the closest associate-professional sales category
  ["sales-representative", "33221", "Business development executive", "related",
    "Business development executives, the closest published category; technical, ICT and financial sales professionals are separate categories."],
  ["customer-service", "42245", "Customer service officer/clerk", "exact"],
  // administrative assistants may also be coded as office clerks (41101)
  ["administrative-assistant", "41201", "Secretary", "related",
    "Secretaries; executive secretaries (33494) and office clerks (41101) are separate categories."],
  ["receptionist", "42241", "Receptionist (general)", "exact"],
  // the title includes related nursing professionals
  ["registered-nurse", "22200", "Registered nurse and related nursing professional (excluding enrolled nurse)", "broader",
    "Registered nurses and related nursing professionals; enrolled nurses are a separate category."],
  ["doctor", "22110", "General practitioner/Physician", "exact"],
  // only pharmacists in patient care
  ["pharmacist", "22621", "Pharmacist (patient care)", "related",
    "Pharmacists in patient care only; pharmacists in other roles are not in these figures."],
  ["medical-technologist", "21342", "Medical laboratory scientist", "exact"],
  ["physical-therapist", "22640", "Physiotherapist", "exact"],
  // care workers in healthcare settings; home-based care workers are not published
  ["caregiver", "53201", "Healthcare assistant", "related",
    "Healthcare assistants; MOM publishes no home-based personal care worker."],
  ["university-lecturer", "23101", "University lecturer", "exact"],
  ["civil-engineer", "21421", "Civil engineer", "exact"],
  ["mechanical-engineer", "21441", "Mechanical engineer", "exact"],
  ["electrical-engineer", "21511", "Electrical engineer", "exact"],
  ["electronics-engineer", "21521", "Electronics engineer", "exact"],
  ["architect", "21610", "Building architect", "exact"],
  ["lawyer", "26111", "Advocate/Solicitor (practising)", "exact"],
  ["electrician", "74110", "Electrician", "exact"],
  ["plumber", "71261", "Plumber", "exact"],
  // a combined title
  ["welder", "72120", "Welder/Flame cutter", "broader", "Welders and flame cutters, counted together."],
  ["carpenter", "71151", "Carpenter", "exact"],
  ["motor-mechanic", "72310", "Automotive mechanic", "exact"],
  ["truck-driver", "83321", "Lorry driver", "exact"],
  ["cook", "51201", "Cook", "exact"],
  ["waiter", "51312", "Waiter", "exact"],
  ["cashier", "52302", "Cashier (general)", "exact"],
  ["shop-salesperson", "52202", "Shop sales assistant", "exact"],
  ["security-guard", "54144", "Private security officer", "exact"],
  // SSOC splits cleaners by where they work
  ["cleaner", "91131", "Office/Commercial/Industrial establishment indoor cleaner", "related",
    "Indoor cleaners in offices, commercial and industrial buildings; hotel, outdoor, residential and food establishment cleaners are separate categories."],
];

/**
 * The industries as the by-industry dataset labels them → the SSIC 2020
 * sections MOM gives for them (its List B) and the name of its table.
 */
const INDUSTRIES = {
  manufacturing: ["C", "Manufacturing"],
  construction: ["F", "Construction"],
  "wholesale & retail trade": ["G46-47", "Wholesale and Retail Trade"],
  "transport & storage": ["H", "Transportation and Storage"],
  "accommodation & food svcs": ["I", "Accommodation and Food Services"],
  "information & communications": ["J", "Information and Communications"],
  "financial & insurance svcs": ["K", "Financial and Insurance Services"],
  "real estate svcs": ["L", "Real Estate Services"],
  "professional svcs": ["M", "Professional Services"],
  "administrative & support svcs": ["N", "Administrative and Support Services"],
  "public administration & education": ["O-P", "Public Administration and Education"],
  "health & social svcs": ["Q", "Health and Social Services"],
  "arts, entertainment & recreation": ["R", "Arts, Entertainment and Recreation"],
  "other community, social & personal svcs": ["S-U", "Other Community, Social and Personal Services"],
};

const MEASURES = [
  ["mthly_gross_wage_25_pctile", "gross-monthly", "p25"],
  ["mthly_gross_wage_50_pctile", "gross-monthly", "median"],
  ["mthly_gross_wage_75_pctile", "gross-monthly", "p75"],
  ["mthly_basic_wage_25_pctile", "basic-monthly", "p25"],
  ["mthly_basic_wage_50_pctile", "basic-monthly", "median"],
  ["mthly_basic_wage_75_pctile", "basic-monthly", "p75"],
];

const WHO = "Full-time resident employees (Singapore citizens and permanent residents with CPF contributions in June) of private-sector establishments with at least 25 employees";

const DEFINITIONS = [
  {
    id: "gross-monthly",
    says: "Monthly gross wage: basic wage plus overtime pay, commissions, allowances and other regular cash payments, before employee CPF contributions and income tax; excludes employer CPF contributions, bonuses, stock options, other lump sums and payments in kind.",
    includes: "gross-cash",
    bonuses: false,
    overtime: true,
    who: `${WHO}.`,
  },
  {
    id: "basic-monthly",
    says: "Monthly basic wage: basic pay before employee CPF contributions and income tax; excludes employer CPF contributions, bonuses, overtime pay, commissions, allowances (shift, food, housing, transport…), other cash payments and payments in kind.",
    includes: "base",
    bonuses: false,
    overtime: false,
    who: `${WHO}, leaving out employees paid by commission.`,
  },
];

const NOTES = [
  "Private-sector establishments with at least 25 employees only: the public sector and small firms are not covered.",
  "Full-time resident employees only; apprentices and trainees, temporary, part-time and piece-rated workers, and anyone who worked part of June are left out. Daily- and hourly-rated wages are converted to a monthly equivalent.",
  "Bonuses are excluded, so occupations paid largely in performance bonuses (brokers, dealers, senior management) look lower than their total pay.",
  "Occupations are coded from the job titles employers report, which MOM notes can lower the figures for managerial and professional occupations.",
  "Occupations and industries that don't meet MOM's publication criteria are not published.",
];

/** A data.gov.sg API call, waiting out a rate limit a couple of times rather than failing at once. */
async function api(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await download(url, { as: "json" });
    } catch (error) {
      if (attempt >= 3 || !/HTTP 429/.test(error.message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 15_000 * (attempt + 1)));
    }
  }
}

/** A dataset's metadata, checked against the edition. */
async function metadata(id, name) {
  const { data } = await api(`${META}/${id}/metadata`);
  const year = EDITION.period.slice(0, 4);
  const expected = `${name}, June ${year}`;
  if (data?.name !== expected) {
    throw new Error(`data.gov.sg ${id} is now "${data?.name}", not "${expected}": a new edition? Bump EDITION in scripts/underpaid/sg.mjs.`);
  }
  if (!data.coverageStart?.startsWith(EDITION.period)) throw new Error(`${id}: coverage starts ${data.coverageStart}, not ${EDITION.period}`);
  if (data.managedBy !== "Ministry of Manpower") throw new Error(`${id}: managed by ${data.managedBy}`);
  return data;
}

/** A dataset's whole CSV, as rows of named cells. */
async function rows(id, columns) {
  await api(`${API}/${id}/initiate-download`);
  let url;
  for (let i = 0; i < 20 && !url; i++) {
    const { data } = await api(`${API}/${id}/poll-download`);
    if (data?.status === "DOWNLOAD_SUCCESS" && data.url) url = data.url;
    else await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  if (!url) throw new Error(`${id}: data.gov.sg never had the download ready`);
  const [header, ...body] = csv(await download(url, { as: "text" })).filter((r) => r.length > 1);
  if (header.join() !== columns.join()) throw new Error(`${id}: unexpected columns ${header.join()}`);
  const year = EDITION.period.slice(0, 4);
  return body.map((cells) => {
    if (cells.length !== columns.length) throw new Error(`${id}: a row has ${cells.length} cells`);
    const row = Object.fromEntries(columns.map((c, i) => [c, cells[i].trim()]));
    if (row.year !== year) throw new Error(`${id}: a row is for ${row.year}, not ${year}`);
    return row;
  });
}

const key = (title) => title.toLowerCase().replace(/\s+/g, " ").trim();

/** The published measures of one row, by definition; a blank or non-numeric cell is left out, never filled. */
function measures(row) {
  const out = {};
  for (const [column, definition, measure] of MEASURES) {
    const cell = row[column];
    if (!/^\d+(\.\d+)?$/.test(cell)) {
      if (cell !== "" && !/^(-|s|na|n\.a\.)$/i.test(cell)) throw new Error(`unexpected cell "${cell}" in ${column}`);
      continue;
    }
    (out[definition] ??= {})[measure] = Number(cell);
  }
  return out;
}

export async function collect({ retrieved }) {
  const allMeta = await metadata(EDITION.all, "Resident Occupational Wages");
  const industryMeta = await metadata(EDITION.industry, "Resident Occupational Wages by Industry");
  const all = await rows(EDITION.all, COLUMNS_ALL);
  const byIndustry = await rows(EDITION.industry, COLUMNS_INDUSTRY);
  if (all.length < 300) throw new Error(`only ${all.length} occupations in the all-industries table`);

  const national = new Map();
  for (const row of all) {
    if (national.has(key(row.occ_desc))) throw new Error(`"${row.occ_desc}" is listed twice`);
    national.set(key(row.occ_desc), row);
  }
  const industries = new Map();
  for (const row of byIndustry) {
    const industry = INDUSTRIES[row.ind];
    if (!industry) throw new Error(`unknown industry "${row.ind}"`);
    const k = `${row.ind}|${key(row.occ_desc)}`;
    if (industries.has(k)) throw new Error(`"${row.occ_desc}" is listed twice in ${row.ind}`);
    industries.set(k, row);
  }
  const seenIndustries = new Set(byIndustry.map((r) => r.ind));
  const absent = Object.keys(INDUSTRIES).filter((i) => !seenIndustries.has(i));
  if (absent.length) throw new Error(`industries missing from the by-industry table: ${absent.join(", ")}`);

  const missing = OCCUPATIONS.filter(([, , title]) => !national.has(key(title)));
  if (missing.length) {
    throw new Error(`no longer published under these titles: ${missing.map(([, code, title]) => `${code} ${title}`).join("; ")}. Check the edition's SSOC titles and update the mapping.`);
  }

  const sourceAll = `mom-ows-${EDITION.period.slice(0, 4)}`;
  const sourceIndustry = `mom-ows-industry-${EDITION.period.slice(0, 4)}`;
  const records = [];
  const add = (source, [occupation, code, title, match, matchNote], row, industry) => {
    for (const [definition, values] of Object.entries(measures(row))) {
      records.push({
        occupation,
        source,
        code: { code, title },
        match,
        ...(matchNote ? { matchNote } : {}),
        area: { level: "national", code: "SG", name: "Singapore" },
        industry,
        definition,
        per: "month",
        values,
        flags: [],
      });
    }
  };
  for (const entry of OCCUPATIONS) {
    add(sourceAll, entry, national.get(key(entry[2])), null);
    for (const [label, [code, name]] of Object.entries(INDUSTRIES)) {
      const row = industries.get(`${label}|${key(entry[2])}`);
      if (row) add(sourceIndustry, entry, row, { code, name });
    }
  }

  const year = EDITION.period.slice(0, 4);
  const source = (id, meta, page) => ({
    id,
    title: meta.name,
    publisher: "Manpower Research and Statistics Department, Ministry of Manpower (Singapore), via data.gov.sg",
    url: page,
    data: [`${API}/${meta.datasetId}/initiate-download`],
    licence: "Singapore Open Data Licence version 1.0",
    licenceUrl: LICENCE,
    attribution: `Contains information from ${meta.name} accessed on ${retrieved} from data.gov.sg which is made available under the terms of the Singapore Open Data Licence version 1.0 ${LICENCE}`,
    period: EDITION.period,
    published: EDITION.released,
    retrieved,
    classification: "SSOC 2024 (Singapore Standard Occupational Classification); industries by SSIC 2020",
    definitions: DEFINITIONS,
    notes: [...NOTES, `Source: Occupational Wage Survey ${year}, Manpower Research and Statistics Department, MOM, supplemented with data from administrative records (MOM, Coverage and Methodology of Occupational Wage Survey, ${year}).`],
  });
  return {
    sources: [
      source(sourceAll, allMeta, `https://data.gov.sg/datasets/${EDITION.all}/view`),
      source(sourceIndustry, industryMeta, `https://data.gov.sg/datasets/${EDITION.industry}/view`),
    ],
    records,
  };
}
