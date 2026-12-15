// Australia: the Australian Bureau of Statistics' Employee Earnings and Hours
// (EEH), a biennial survey of employers about the last pay period ending on or
// before mid-May. CC BY 4.0. Two of its data cubes publish earnings by
// occupation, and both are read:
//
//   "All employees … by detailed occupation (ANZSCO 4 digit)": the average
//     weekly total cash earnings of every employee in a unit group, full-time
//     and part-time alike. The finest occupations EEH publishes.
//   "Full-time non-managerial employees paid at the adult rate … by detailed
//     occupation (ANZSCO 3 digit)": the same measure for full-time adults only,
//     in the coarser minor groups.
//
// Both are means. EEH publishes medians and percentiles by occupation only for
// the eight ANZSCO major groups, too coarse to use here. Figures stay weekly.
//
// ABS marks an estimate's quality with a cell comment, not in the value:
// "relative standard error of 25% to 50%" is kept with a flag; "greater than
// 50%", "not available for publication", "no observations" and "nil" are left
// out. Any other comment on a value read here stops the run.
//
// A new edition: the adapter starts from the publication's latest-release page
// and finds both cubes by their descriptions, so a new release is read as is,
// unless ABS changes the classification (EEH may move to OSCA), the cubes'
// layout or a unit group's title: then it stops with a message. Re-check the
// table below against the new codes (and the ANZSCO/OSCA browse pages) and run
// `node scripts/salaries.mjs AU`. To pin an edition, set RELEASE to its
// reference-period slug ("may-2025").
import { download, unzip, workbook } from "./xlsx.mjs";

const RELEASE = "latest-release";
const PUBLICATION = "https://www.abs.gov.au/statistics/labour/earnings-and-working-conditions/employee-earnings-and-hours-australia";
const METHODOLOGY = "https://www.abs.gov.au/methodologies/employee-earnings-and-hours-australia-methodology";
const LICENCE = "https://www.abs.gov.au/website-privacy-copyright-and-disclaimer";
const AUSTRALIA = { level: "national", code: "AU", name: "Australia" };

/** The two cubes, found on the release page by their population and description. */
const CUBES = {
  unit: {
    title: /^Data cube \d+\. All employees$/i,
    describes: /^Average weekly total cash earnings, average age - sex: by detailed occupation \(ANZSCO 4 digit\)$/i,
    table: /^Table 1 ALL EMPLOYEES, Average weekly total cash earnings, Average age–Sex, Occupation$/,
    definition: "all-employees",
  },
  minor: {
    title: /^Data cube \d+\. Full-time non-managerial employees paid at the adult rate$/i,
    describes: /- sex: by detailed occupation \(ANZSCO 3 digit\)$/i,
    table: /^Table 1 FULL-TIME NON-MANAGERIAL EMPLOYEES PAID AT THE ADULT RATE, .*Average weekly ordinary time and total cash earnings.*–Sex, Occupation$/,
    definition: "full-time-adult",
  },
};

/**
 * Occupation id → ANZSCO 2022 unit group (4 digit) and title as the cube
 * prints it, and how well it matches. Contents were checked against ABS's
 * ANZSCO 2022 browse pages. The minor group (3 digit) record follows from the
 * unit group: exact only when the unit group is exact and alone in its minor
 * group, otherwise broader (or related), with the other unit groups named.
 * `{ minor: false }` leaves the full-time record out; `{ minor: [match, note] }`
 * says it outright where the minor group is a better match than the unit group.
 *
 * Left out on purpose:
 *   financial-analyst  ANZSCO has no financial analyst; the nearest groups
 *                      (investment advisers and managers, management analysts) are different jobs
 *   product-manager    no ANZSCO occupation for it
 */
const OCCUPATIONS = [
  // 2613 also holds software testers, DevOps and cyber security engineers, penetration testers
  ["software-developer", "2613", "Software and applications programmers", "broader",
    "Analyst programmers, developer programmers and software engineers, with software testers, DevOps engineers, cyber security engineers and penetration testers."],
  // a combined title
  ["web-developer", "2612", "Multimedia specialists and web developers", "broader",
    "Web developers and multimedia specialists, counted together."],
  // ICT quality assurance engineers and systems test engineers share it with ICT support engineers
  ["qa-tester", "2632", "ICT support and test engineers", "broader",
    "ICT quality assurance engineers and systems test engineers, with ICT support engineers; software testers are counted with programmers (2613)."],
  ["systems-administrator", "2621", "Database and systems administrators, and ICT security specialists", "broader",
    "Systems administrators, database administrators and cyber security specialists, counted together."],
  ["database-administrator", "2621", "Database and systems administrators, and ICT security specialists", "broader",
    "Database administrators, systems administrators and cyber security specialists, counted together."],
  // computer network and systems engineers, network administrators, network analysts
  ["network-engineer", "2631", "Computer network professionals", "exact"],
  // the cyber security analysts, architects and GRC specialists are here
  ["security-analyst", "2621", "Database and systems administrators, and ICT security specialists", "broader",
    "Cyber security analysts, architects and governance specialists, counted with database and systems administrators."],
  // ANZSCO 2022 put data scientists and data analysts with actuaries, mathematicians and statisticians
  ["data-scientist", "2241", "Mathematical science professionals", "broader",
    "Data scientists and data analysts, with actuaries, mathematicians and statisticians."],
  ["data-analyst", "2241", "Mathematical science professionals", "broader",
    "Data analysts and data scientists, with actuaries, mathematicians and statisticians."],
  // ICT business analysts and systems analysts; ANZSCO 2022 added UX designers
  ["systems-analyst", "2611", "ICT business and systems analysts", "broader",
    "ICT business analysts and systems analysts, with user experience designers."],
  // hardware technicians, ICT customer support officers, web administrators
  ["it-support", "3131", "ICT support technicians", "exact"],
  // ANZSCO 2022 added User Experience Designer (ICT) to this unit group
  ["ux-designer", "2611", "ICT business and systems analysts", "broader",
    "ANZSCO 2022 counts user experience designers with ICT business analysts and systems analysts."],
  // illustrators, multimedia and web designers are in it
  ["graphic-designer", "2324", "Graphic and web designers, and illustrators", "broader",
    "Graphic designers with illustrators, multimedia designers and web designers."],
  // CIOs, ICT project managers; a manager group, so no full-time non-managerial figure
  ["it-manager", "1351", "ICT managers", "exact", undefined, { minor: false }],
  // ANZSCO's project administrators; project managers proper are under each field's managers
  ["project-manager", "5111", "Contract, program and project administrators", "related",
    "Contract administrators and program or project administrators; ANZSCO puts project managers in each field's managers group (ICT project managers in ICT managers, for example)."],
  ["accountant", "2211", "Accountants", "exact"],
  ["bookkeeper", "5512", "Bookkeepers", "exact"],
  // HR advisers, recruitment consultants, workplace relations advisers
  ["hr-specialist", "2231", "Human resource professionals", "exact"],
  // market research analysts, advertising specialists and content creators share it
  ["marketing-specialist", "2251", "Advertising and marketing professionals", "broader",
    "Marketing specialists with advertising specialists, market research analysts, digital marketing analysts and content creators."],
  ["sales-representative", "6113", "Sales representatives", "exact"],
  // team leaders are counted with operators
  ["customer-service", "5411", "Call or contact centre workers", "broader",
    "Call or contact centre operators, with their team leaders."],
  // general and legal secretaries
  ["administrative-assistant", "5212", "Secretaries", "broader",
    "Secretaries (general) and legal secretaries."],
  ["receptionist", "5421", "Receptionists", "exact"],
  ["registered-nurse", "2544", "Registered nurses", "exact"],
  ["doctor", "2531", "General practitioners and resident medical officers", "broader",
    "General practitioners, with resident medical officers (hospital doctors not yet in a specialty)."],
  ["pharmacist", "2515", "Pharmacists", "exact"],
  ["medical-technologist", "2346", "Medical scientists", "broader",
    "Medical laboratory scientists, with respiratory scientists."],
  ["physical-therapist", "2525", "Physiotherapists", "exact"],
  // home-based and residential care alike
  ["caregiver", "4231", "Aged and disabled carers", "broader",
    "Aged or disabled carers, in people's homes and in residential care alike."],
  ["secondary-teacher", "2414", "Secondary school teachers", "exact"],
  ["primary-teacher", "2412", "Primary school teachers", "exact"],
  ["university-lecturer", "2421", "University lecturers and tutors", "exact"],
  ["civil-engineer", "2332", "Civil engineering professionals", "broader",
    "Civil, structural, geotechnical and transport engineers, with quantity surveyors."],
  ["mechanical-engineer", "2335", "Industrial, mechanical and production engineers", "broader",
    "Mechanical engineers, with industrial and production or plant engineers."],
  ["electrical-engineer", "2333", "Electrical engineers", "exact"],
  ["electronics-engineer", "2334", "Electronics engineers", "exact"],
  ["architect", "2321", "Architects and landscape architects", "broader",
    "Architects, with landscape architects."],
  // barristers (2711) are published separately, and most are self-employed, outside the survey
  ["lawyer", "2713", "Solicitors", "related",
    "Solicitors only; barristers are a separate group, and mostly self-employed, which the survey doesn't cover.",
    { minor: ["broader", "Solicitors, barristers, and judicial and other legal professionals, counted together."] }],
  ["electrician", "3411", "Electricians", "exact"],
  ["plumber", "3341", "Plumbers", "exact"],
  // metal fabricators share it
  ["welder", "3223", "Structural steel and welding trades workers", "broader",
    "Welders, with metal fabricators."],
  ["carpenter", "3312", "Carpenters and joiners", "exact"],
  ["motor-mechanic", "3212", "Motor mechanics", "exact"],
  ["truck-driver", "7331", "Truck drivers", "exact"],
  // chefs are 3513
  ["cook", "3514", "Cooks", "exact"],
  ["waiter", "4315", "Waiters", "exact"],
  ["cashier", "6311", "Checkout operators and office cashiers", "exact"],
  ["shop-salesperson", "6211", "Sales assistants (general)", "exact"],
  // crowd controllers, monitors, loss prevention officers, private investigators share it
  ["security-guard", "4422", "Security officers and guards", "broader",
    "Security officers, with crowd controllers, alarm monitors, armoured car escorts, loss prevention officers and private investigators."],
  ["cleaner", "8112", "Commercial cleaners", "exact"],
];

const COMMENTS = [
  [/^estimate has a relative standard error of 25% to 50%/i, "rse"],
  [/^estimate has a relative standard error greater than 50%/i, "omit"],
  [/^not available for publication/i, "omit"],
  [/^no observations recorded/i, "omit"],
  [/^nil or rounded to zero/i, "omit"],
];
const RSE_FLAG = "estimate has a relative standard error of 25% to 50%";

const strip = (html) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** The release page's data cubes: their heading, description and xlsx link. */
function cubesOn(html) {
  return html
    .split(/class="abs-data-download-content"/)
    .slice(1)
    .map((block) => ({
      title: strip(/<h3\b[^>]*>([\s\S]*?)<\/h3>/.exec(block)?.[1] ?? ""),
      describes: strip(/field--name-field-abs-download-desc[^>]*>([\s\S]*?)<\/div>/.exec(block)?.[1] ?? ""),
      href: /href="([^"]+\.xlsx)"/.exec(block)?.[1],
    }));
}

function find(cubes, want) {
  const found = cubes.filter((c) => want.title.test(c.title) && want.describes.test(c.describes) && c.href);
  if (found.length !== 1) throw new Error(`expected one data cube matching ${want.title} / ${want.describes}, found ${found.length}`);
  return { ...found[0], url: new URL(found[0].href, "https://www.abs.gov.au").href };
}

/** One sheet's cell comments (where ABS puts its quality markers), by cell reference. */
function comments(buffer, sheetName) {
  const files = unzip(buffer);
  const read = (name) => {
    const f = files.get(name);
    if (!f) throw new Error(`missing ${name}`);
    return f().toString("utf8");
  };
  const sheet = [...read("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]).find((s) => s.includes(`name="${sheetName}"`));
  if (!sheet) throw new Error(`no sheet ${sheetName}`);
  const rid = /r:id="([^"]+)"/.exec(sheet)[1];
  const rels = read("xl/_rels/workbook.xml.rels");
  const target = new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*>`).exec(rels)?.[0];
  const path = /Target="([^"]+)"/.exec(target ?? "")?.[1]?.replace(/^\/?xl\//, "");
  if (!path) throw new Error(`no file for sheet ${sheetName}`);
  const [dir, file] = [path.slice(0, path.lastIndexOf("/")), path.slice(path.lastIndexOf("/") + 1)];
  const sheetRels = `xl/${dir}/_rels/${file}.rels`;
  const out = new Map();
  if (!files.has(sheetRels)) return out;
  const link = /Target="([^"]*comments[^"]*)"/.exec(read(sheetRels))?.[1];
  if (!link) return out;
  const commentsFile = link.startsWith("/") ? link.slice(1) : `xl/${new URL(link, `file:///${dir}/`).pathname.slice(1)}`;
  for (const m of read(commentsFile).matchAll(/<comment\b[^>]*\bref="([A-Z]+\d+)"[^>]*>([\s\S]*?)<\/comment>/g)) {
    const text = [...m[2].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("").replace(/\s+/g, " ").trim();
    out.set(m[1], text);
  }
  return out;
}

const letters = (col) => {
  let s = "";
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** A published value, its flags, or null when ABS doesn't stand behind it. */
function value(rows, notes, row, col) {
  const x = rows[row]?.[col];
  const note = notes.get(`${letters(col)}${row + 1}`);
  const kind = note === undefined ? "ok" : COMMENTS.find(([re]) => re.test(note))?.[1];
  if (!kind) throw new Error(`unexpected comment on ${letters(col)}${row + 1}: "${note}"`);
  if (typeof x !== "number" || kind === "omit") return null;
  return { mean: Math.round(x * 10) / 10, flags: kind === "rse" ? [RSE_FLAG] : [] };
}

/** Reads one cube: its title line, release date, and the column for persons' average weekly total cash earnings. */
async function readCube(cube, want) {
  const buffer = await download(cube.url);
  const sheets = workbook(buffer);
  if (!sheets.has("Table_1")) throw new Error(`${cube.url}: no Table_1`);
  const rows = sheets.get("Table_1")();
  const heading = String(rows[0]?.[0] ?? "");
  const released = /^Released at .*?(\d{1,2}) (\w{3}) (\d{4})$/.exec(String(rows[2]?.[0] ?? ""));
  const table = String(rows[3]?.[0] ?? "").trim();
  if (!/^63060DO\d{3}_\d{6} Employee Earnings and Hours, Australia, \w+ \d{4}$/.test(heading) || !released || !want.table.test(table))
    throw new Error(`${cube.url}: unexpected heading (${heading} / ${rows[2]?.[0]} / ${table})`);
  let col;
  if (want === CUBES.unit) {
    const r = rows.findIndex((row) => row?.[1] === "AVERAGE WEEKLY TOTAL CASH EARNINGS ($)");
    if (r < 0 || rows[r][4] !== "AVERAGE AGE (years)" || rows[r + 1]?.slice(1, 4).join("|") !== "Males|Females|Persons")
      throw new Error(`${cube.url}: unexpected columns`);
    col = 3;
  } else {
    const r = rows.findIndex((row) => row?.[1] === "Males");
    const persons = rows[r]?.indexOf("Persons") ?? -1;
    if (r < 0 || persons < 0) throw new Error(`${cube.url}: no persons columns`);
    col = rows[r + 1]?.indexOf("Average weekly total cash earnings", persons) ?? -1;
    if (col < 0 || rows[r + 2]?.[col] !== "$") throw new Error(`${cube.url}: no average weekly total cash earnings for persons`);
  }
  const digits = want === CUBES.unit ? 4 : 3;
  const notes = comments(buffer, "Table_1");
  const groups = new Map();
  for (const [i, row] of rows.entries()) {
    const m = new RegExp(`^(\\d{${digits}}) (.+?)\\s*$`).exec(String(row?.[0] ?? ""));
    if (m) groups.set(m[1], { title: m[2], value: value(rows, notes, i, col) });
  }
  if (groups.size < (digits === 4 ? 300 : 80)) throw new Error(`${cube.url}: only ${groups.size} occupations`);
  const month = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" }[released[2]];
  if (!month) throw new Error(`${cube.url}: unreadable release date`);
  return { heading, released: `${released[3]}-${month}-${released[1].padStart(2, "0")}`, groups };
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export async function collect({ retrieved }) {
  const page = await download(`${PUBLICATION}/${RELEASE}`, { as: "text" });
  const cubes = cubesOn(page);
  const unit = find(cubes, CUBES.unit);
  const minor = find(cubes, CUBES.minor);
  // the reference period, from the cubes' own address: …/may-2025/63060DO011_202505.xlsx
  const slug = /\/employee-earnings-and-hours-australia\/([a-z]+-\d{4})\//.exec(unit.url)?.[1];
  if (!slug || !minor.url.includes(`/${slug}/`)) throw new Error(`can't tell the reference period from ${unit.url}`);
  const [monthName, year] = slug.split("-");
  const period = `${year}-${String(MONTHS.indexOf(monthName) + 1).padStart(2, "0")}`;
  if (period.endsWith("-00")) throw new Error(`unreadable reference period ${slug}`);

  // the classification, as the methodology names it; anything but ANZSCO 2022 needs a new mapping
  const method = strip(await download(`${METHODOLOGY}/${slug}`, { as: "text" }));
  const classification = /Occupation is classified according to the (.+?)\s*\./.exec(method)?.[1];
  if (classification !== "Australian and New Zealand Standard Classification of Occupations, 2022")
    throw new Error(`occupations are classified by "${classification}", not ANZSCO 2022: re-check the mapping`);

  const units = await readCube(unit, CUBES.unit);
  const minors = await readCube(minor, CUBES.minor);
  const titleOf = (heading) => heading.replace(/^\S+ /, ""); // "Employee Earnings and Hours, Australia, May 2025"
  if (titleOf(units.heading) !== titleOf(minors.heading) || units.released !== minors.released) throw new Error("the two cubes are from different releases");
  const title = titleOf(units.heading);
  if (!title.toLowerCase().endsWith(slug.replace("-", " "))) throw new Error(`${title} is not the ${slug} release`);

  const id = `abs-eeh-${year}`;
  const records = [];
  const skipped = [];
  const add = (occupation, code, groupTitle, found, match, matchNote, definition) => {
    if (!found.value) return skipped.push(`${occupation} (${code}, ${definition}): not published`);
    records.push({
      occupation,
      source: id,
      code: { code, title: groupTitle },
      match,
      ...(match === "exact" ? {} : { matchNote }),
      area: AUSTRALIA,
      industry: null,
      definition,
      per: "week",
      values: { mean: found.value.mean },
      flags: found.value.flags,
    });
  };
  for (const [occupation, code, expected, match, note, options = {}] of OCCUPATIONS) {
    const found = units.groups.get(code);
    if (!found) throw new Error(`unit group ${code} (${expected}) is not in ${unit.url}`);
    if (found.title.toLowerCase() !== expected.toLowerCase()) throw new Error(`unit group ${code} is now "${found.title}", not "${expected}": re-check the mapping`);
    add(occupation, code, found.title, found, match, note, CUBES.unit.definition);
    if (options.minor === false) continue;
    const minorCode = code.slice(0, 3);
    const group = minors.groups.get(minorCode);
    if (!group) throw new Error(`minor group ${minorCode} is not in ${minor.url}`);
    const siblings = [...units.groups].filter(([c]) => c.startsWith(minorCode) && c !== code).map(([, g]) => (/^[A-Z]{2}/.test(g.title) ? g.title : g.title[0].toLowerCase() + g.title.slice(1)));
    if (options.minor) {
      add(occupation, minorCode, group.title, group, options.minor[0], options.minor[1], CUBES.minor.definition);
      continue;
    }
    const minorMatch = match === "related" ? "related" : match === "exact" && siblings.length === 0 ? "exact" : "broader";
    const others = siblings.length ? ` Also counts ${siblings.length > 1 ? siblings.slice(0, -1).join("; ") + "; and " + siblings.at(-1) : siblings[0]}.` : "";
    add(occupation, minorCode, group.title, group, minorMatch, `${note ?? `${found.title}.`}${others}`, CUBES.minor.definition);
  }
  if (skipped.length) console.warn(`AU: not published, left out: ${skipped.join("; ")}`);

  const accessed = new Date(`${retrieved}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const reference = `${monthName[0].toUpperCase()}${monthName.slice(1)} ${year}`;
  const says =
    "Average (mean) weekly total cash earnings: gross pay for ordinary hours (including allowances, penalty rates, regular bonuses and commissions, and amounts salary sacrificed) plus overtime, for the last pay period ending on or before the survey date in " +
    `${reference}, converted to a weekly amount. Leaves out irregular payments such as annual bonuses, leave loading and termination pay, and non-cash benefits.`;
  const source = {
    id,
    title,
    publisher: "Australian Bureau of Statistics",
    url: `${PUBLICATION}/${slug}`,
    data: [unit.url, minor.url],
    licence: "Creative Commons Attribution 4.0 International (CC BY 4.0)",
    licenceUrl: LICENCE,
    // ABS's own format for a data cube ("How to cite ABS sources")
    attribution: `Australian Bureau of Statistics (${reference}) '${unit.title}' and '${minor.title}' [data sets], ${title.replace(/, \w+ \d{4}$/, "")}, ${PUBLICATION}/${slug}, accessed ${accessed}.`,
    period,
    published: units.released,
    retrieved,
    classification: "ANZSCO 2022 (Australian and New Zealand Standard Classification of Occupations, 2022)",
    definitions: [
      // first: the benchmark /underpaid compares a salary with (a source's first definition is its benchmark)
      {
        id: CUBES.minor.definition,
        says,
        includes: "gross-cash",
        bonuses: false,
        overtime: true,
        who:
          "Full-time non-managerial employees paid at the full adult rate for their occupation, by ANZSCO minor group (3 digit): no part-time employees, no employees their employer classes as managerial, and none paid junior, apprentice or trainee, or disability rates. Full-time is the agreed or award full-time hours for the occupation, or 35 hours a week or more where none apply.",
      },
      {
        id: CUBES.unit.definition,
        says,
        includes: "gross-cash",
        bonuses: false,
        overtime: true,
        who:
          "All employees in an occupation's ANZSCO unit group (4 digit): full-time and part-time, permanent, fixed-term and casual, managerial and not, at any rate of pay (adult, junior, apprentice or trainee). Because part-time employees are counted, the average is well below a full-time wage in occupations where part-time work is common.",
      },
    ],
    notes: [
      "A survey of employers, held every two years; figures are estimates from a sample.",
      "Means, not medians: ABS publishes medians and percentiles only for the eight broad occupation groups, so only averages are used here, and a few high earners pull an average up.",
      "Estimates with a relative standard error of 25% to 50% are flagged; those above 50%, and those ABS does not publish, are left out.",
      "The survey leaves out businesses in agriculture, forestry and fishing, the permanent defence forces, private households, the self-employed and people paid by commission only.",
      "Non-managerial is the employer's classification, not the occupation's: some employees in manager occupations are counted as non-managerial, and some professionals as managerial.",
    ],
  };
  return { sources: [source], records };
}
