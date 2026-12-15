// The Philippines: PSA's 2024 Occupational Wages Survey (OWS).
//
// psa.gov.ph and OpenSTAT refuse automated clients (a bot check), and this
// project never gets around one. So the figures were read by a person's own
// browser from PSA's published files and transcribed, as published, into
// ph-ows-2024.json; this adapter only reads that file and maps it. Re-read the
// files when PSA publishes the next survey (every two years; 2026 data around
// late 2027), and compare every changed value with them before committing.
//
// What PSA publishes and what that means here:
// - Occupations are published only within industries ("industry-specific
//   occupations"), never across all industries. Where one industry's activity
//   is the occupation's own (nurses in human health, software developers in
//   computer programming), that record is marked `benchmark` and the page
//   compares with it, saying so. Occupations without such an industry get no
//   single benchmark, only their industries.
// - General office clerks are a benchmark occupation surveyed in every
//   industry: they alone have a national figure, regions and major industries.
// - Averages only (no medians or percentiles). Coefficients of variation over
//   10% are flagged, as PSA's own notes ask; none is ever left out or changed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(HERE, "ph-ows-2024.json");

/**
 * occupation → the PSOC 2012 unit group, the match, a note when not exact,
 * the benchmark industry (only where it is the occupation's own), and titles
 * PSA uses for something narrower or different under the same code (left out).
 */
const MAP = [
  { occupation: "software-developer", psoc: "2512", match: "exact", benchmark: "J62" },
  { occupation: "web-developer", psoc: "2513", match: "broader", note: "PSOC 2513 Web and Multimedia Developers: web developers together with multimedia (animation, game and digital media) developers." },
  { occupation: "systems-analyst", psoc: "2511", match: "exact", benchmark: "J62" },
  { occupation: "database-administrator", psoc: "2521", match: "broader", note: "PSOC 2521 Database Designers and Administrators: designers of databases as well as those who run them." },
  { occupation: "systems-administrator", psoc: "2522", match: "exact" },
  { occupation: "network-engineer", psoc: "2523", match: "exact" },
  { occupation: "it-support", psoc: "3512", match: "exact" },
  { occupation: "graphic-designer", psoc: "2166", match: "broader", note: "PSOC 2166 Graphic and Multimedia Designers: graphic designers together with multimedia designers and animators." },
  { occupation: "accountant", psoc: "2411", match: "exact", benchmark: "M69" },
  { occupation: "financial-analyst", psoc: "2413", match: "exact" },
  { occupation: "hr-specialist", psoc: "2423", match: "exact" },
  { occupation: "marketing-specialist", psoc: "2431", match: "broader", note: "PSOC 2431 Advertising and Marketing Professionals: advertising specialists as well as marketing." , benchmark: "M73" },
  {
    occupation: "sales-representative",
    psoc: "3322",
    match: "exact",
    titles: { "Sales Supervisors/Commercial Sales Representatives": { match: "broader", note: "Sales supervisors and commercial sales representatives, published together in this industry." } },
  },
  { occupation: "customer-service", psoc: "4222", match: "exact", benchmark: "N8221" },
  { occupation: "office-clerk", psoc: "4110", match: "exact" },
  { occupation: "receptionist", psoc: "4226", match: "exact" },
  { occupation: "registered-nurse", psoc: "2221", match: "exact", benchmark: "Q86" },
  { occupation: "doctor", psoc: "2211", match: "exact", benchmark: "Q86" },
  { occupation: "pharmacist", psoc: "2262", match: "exact" },
  { occupation: "medical-technologist", psoc: "3212", match: "exact", benchmark: "Q86" },
  { occupation: "physical-therapist", psoc: "2264", match: "exact", benchmark: "Q86" },
  { occupation: "caregiver", psoc: "5321", match: "related", note: "PSOC 5321 Health Care Assistants, in hospitals and clinics: PSA publishes no home-based personal care workers (5322).", benchmark: "Q86" },
  { occupation: "secondary-teacher", psoc: "2330", match: "exact", benchmark: "P85" },
  { occupation: "primary-teacher", psoc: "2341", match: "exact", benchmark: "P85" },
  { occupation: "university-lecturer", psoc: "2310", match: "broader", note: "PSOC 2310 University and Higher Education Teachers: every rank, from instructors to professors.", benchmark: "P85" },
  {
    occupation: "civil-engineer",
    psoc: "2142",
    match: "exact",
    benchmark: "F",
    titles: { "Civil Engineers including Geodetic Engineers": { match: "broader", note: "Civil engineers together with geodetic engineers, in this industry." } },
  },
  {
    occupation: "mechanical-engineer",
    psoc: "2144",
    match: "exact",
    titles: { "Mechanical Engineer/ Marine Engineers": { match: "broader", note: "Mechanical engineers together with marine engineers, in this industry." } },
  },
  { occupation: "electrical-engineer", psoc: "2151", match: "exact" },
  { occupation: "electronics-engineer", psoc: "2152", match: "exact", benchmark: "C26" },
  { occupation: "architect", psoc: "2161", match: "exact", benchmark: "M71" },
  { occupation: "electrician", psoc: "7411", match: "exact", benchmark: "F" },
  { occupation: "plumber", psoc: "7126", match: "exact" },
  { occupation: "welder", psoc: "7212", match: "broader", note: "PSOC 7212 Welders and Flame Cutters." },
  { occupation: "carpenter", psoc: "7115", match: "exact" },
  { occupation: "motor-mechanic", psoc: "7231", match: "exact", benchmark: "G45" },
  { occupation: "truck-driver", psoc: "8332", match: "exact", benchmark: "H49 only" },
  { occupation: "cook", psoc: "5120", match: "exact", benchmark: "I55/I56" },
  { occupation: "waiter", psoc: "5131", match: "broader", note: "Service crew: food attendants and food servers as well as waiters.", benchmark: "I55/I56" },
  {
    occupation: "cashier",
    psoc: "5230",
    match: "exact",
    benchmark: "G47",
    titles: { "Cashiers and Ticket Clerks": { match: "broader", note: "Cashiers together with ticket clerks, in this industry." } },
  },
  { occupation: "security-guard", psoc: "5414", match: "exact", benchmark: "N80" },
];

const NATIONAL = { level: "national", code: "PH", name: "Philippines" };
const ID = "psa-ows-2024";
const DEFINITION = "ows-wage-rate";

/** Rounded to the centavo, as stored. */
const r2 = (v) => Math.round(v * 100) / 100;

function flags(cv) {
  if (typeof cv !== "number" || !Number.isFinite(cv)) throw new Error("a coefficient of variation is missing");
  return cv > 10 ? [`PSA: coefficient of variation ${cv.toFixed(1)}%, above the 10% beyond which PSA says to use an estimate with caution`] : [];
}

export async function collect() {
  const raw = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const records = [];
  const used = new Set();

  for (const m of MAP) {
    if (m.psoc === "4110") continue; // office clerks come from their own tables, below
    const rows = raw.occupations.rows.filter(([psoc]) => psoc === m.psoc);
    if (!rows.length) throw new Error(`no ${m.psoc} rows for ${m.occupation}`);
    if (m.benchmark && !rows.some(([, ind]) => ind === m.benchmark)) throw new Error(`${m.occupation}: no ${m.benchmark} row to be its benchmark`);
    for (const [psoc, ind, title, estimate, cv] of rows) {
      const name = raw.industries[ind];
      if (!name) throw new Error(`unknown industry ${ind}`);
      if (!(estimate > 0)) throw new Error(`${psoc} ${ind}: no estimate`);
      const t = m.titles?.[title];
      const match = t?.match ?? m.match;
      const note = t?.note ?? m.note;
      used.add(`${psoc}|${ind}`);
      records.push({
        occupation: m.occupation,
        source: ID,
        code: { code: psoc, title },
        match,
        ...(match !== "exact" || note ? { matchNote: note ?? `PSOC ${psoc} ${title}.` } : {}),
        area: NATIONAL,
        industry: { code: ind, name },
        definition: DEFINITION,
        per: "month",
        values: { mean: r2(estimate) },
        flags: flags(cv),
        ...(m.benchmark === ind ? { benchmark: true } : {}),
      });
    }
  }
  const unused = raw.occupations.rows.filter(([psoc, ind]) => !used.has(`${psoc}|${ind}`));
  if (unused.length) throw new Error(`transcribed rows with no mapping: ${unused.map(([p, i]) => `${p} ${i}`).join(", ")}`);

  // General office clerks: national, by major industry group, by region (Statistical Tables 5 and 6).
  const clerk = { occupation: "office-clerk", source: ID, code: { code: "4110", title: "General Office Clerks" }, match: "exact", definition: DEFINITION, per: "month", flags: [] };
  records.push({ ...clerk, area: NATIONAL, industry: null, values: { mean: raw.clerks.national } });
  for (const [code, name, value] of raw.clerks.industries) records.push({ ...clerk, area: NATIONAL, industry: { code, name }, values: { mean: value } });
  for (const [code, name, value] of raw.clerks.regions) records.push({ ...clerk, area: { level: "region", code: `PH-${code}`, name }, industry: null, values: { mean: value } });

  const source = {
    id: ID,
    title: "2024 Occupational Wages Survey",
    publisher: "Philippine Statistics Authority",
    url: "https://psa.gov.ph/statistics/occupational-wages-survey",
    data: [raw.files.errors, raw.files.tables],
    licence: "Creative Commons Attribution 4.0 International (CC BY 4.0)",
    licenceUrl: "https://psa.gov.ph/terms-of-use",
    attribution:
      "Source: Philippine Statistics Authority, 2024 Occupational Wages Survey (https://psa.gov.ph/terms-of-use). Changes: selected occupations only; values rounded to the centavo; monthly figures shown per year as twelve months where the page converts them.",
    period: "2024-08",
    published: "2025-11-25",
    retrieved: raw.read,
    classification: "2012 Philippine Standard Occupational Classification (PSOC, based on ISCO-08) within industries of the 2009 Philippine Standard Industrial Classification (PSIC)",
    definitions: [
      {
        id: DEFINITION,
        says: "Average monthly wage rate: basic pay plus regular or guaranteed cash allowances, for the payroll period that includes 31 August 2024. Overtime, bonuses (the 13th month included) and pay in kind are not in it.",
        includes: "base-allowances",
        bonuses: false,
        overtime: false,
        who: "Time-rated workers on a full-time basis in formal establishments employing 10 or more persons, in the industries the survey covers; public education, public health, public administration and some other activities are not covered.",
      },
    ],
    notes: [
      "The OWS is held every two years; this, the fifteenth, covers 78 industries and 693 industry-specific occupations, with the payroll period as of 31 August 2024 as its reference.",
      "Occupations are published only within industries, never across all of them. Where an industry's activity is the occupation's own (nurses in human health activities, software developers in computer programming), the page compares with that industry's figure and says so; other occupations are shown by industry only.",
      "General office clerks and elementary occupations are benchmark occupations surveyed in every industry; general office clerks are the only occupation here with a national figure and figures by region.",
      "Averages only: PSA publishes no medians or percentiles for occupations. Estimates with a coefficient of variation above 10% should, in PSA's words, be used with caution; they are flagged here, never left out.",
      "Occupation figures come from PSA's table of standard errors and coefficients of variation (its Table 1), which carries each estimate; office clerks' from the statistical tables, whose rounding can differ from that file's by a few pesos.",
      "Coverage: the whole country; formal establishments employing 10 or more persons; agriculture included; central banking, public administration and defence, public education, public health and some informal activities excluded.",
      "psa.gov.ph refuses automated clients, so these figures were transcribed from PSA's files by a person's browser on the day read; scripts/underpaid/ph-ows-2024.json holds the transcription.",
    ],
  };
  return { sources: [source], records };
}
