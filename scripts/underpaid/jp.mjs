// Japan: the Ministry of Health, Labour and Welfare's Basic Survey on Wage
// Structure (賃金構造基本統計調査), its occupation tables (職種, 一般労働者),
// read from e-Stat's public file downloads (no API key: e-Stat's API needs a
// registered appId, which this site doesn't have).
//
// The newest edition is found on e-Stat's file index for the survey (the
// official download listing): the latest "令和N年賃金構造基本統計調査", its
// 一般労働者 → 職種 tables and its 標準誤差率 tables, picked by their titles.
// To pin an edition instead, set EDITION below to its 令和 year (7 = 2025).
//
// Three tables, all for ordinary (full-time) workers, both sexes, every
// industry, every enterprise of 10+ employees, all ages:
//   第1表   per occupation: きまって支給する現金給与額, 所定内給与額 (June,
//           monthly), 年間賞与その他特別給与額 (the previous calendar year), 労働者数
//   第17表  per occupation: the distribution of 所定内給与額 (deciles, quartiles,
//           median) — published, so stored alongside the mean
//   誤差率表4 per occupation: the standard error rate of the 所定内給与額 mean,
//           and MHLW's own "*" for estimates it considers unreliable
// Money is published in 千円 (thousands of yen) to one decimal: stored ×1000,
// exactly. 労働者数 is published in 十人 (tens of people): stored ×10.
// Anything that doesn't look as expected throws; nothing is written half-read.
import { download, workbook } from "./xlsx.mjs";

/** 令和 year of the edition to read, or null for the newest on e-Stat. */
const EDITION = null;

/**
 * Whether to store 年間賞与その他特別給与額 (the previous year's bonuses) as its
 * own `per: "year"` record (definition jp-bonus, `includes: "bonus-only"`),
 * which /underpaid shows on top of the monthly benchmark, never as one. MHLW
 * publishes no annual total, and none is computed here.
 */
const BONUS = true;

/**
 * Our occupations → the survey's occupation (集計職種区分, its four-digit code
 * from 「集計役職区分及び集計職種区分一覧表」), with the English from MHLW's own
 * 英訳対照表 where it reads well. Each non-exact match says what the category
 * covers, from MHLW's 「役職及び職種解説」.
 *
 * Skipped, for want of a credible category: data-scientist, data-analyst,
 * qa-tester, database-administrator, it-support (none named in the
 * survey's IT categories); it-manager, project-manager, product-manager (all
 * managers are one category, 管理的職業従事者); financial-analyst (in
 * その他の経営・金融・保険専門職業従事者 with management consultants and
 * labour and social security attorneys); sales-representative (split five
 * ways by what is sold, none of them the whole job); cashier (cashiers are
 * counted inside 販売店員, shop sales staff).
 */
const MAP = [
  // ソフトウェア作成者: programmers, in-house system engineers, technical specialists, CG programmers.
  { occupation: "software-developer", code: "1104", ja: "ソフトウェア作成者", en: "Software creators", match: "broader",
    note: "Everyone who specifies, designs and programs software: programmers, in-house system engineers, technical specialists and CG programmers. System consultants and designers are counted separately." },
  // Web developers who program are counted in ソフトウェア作成者 (network programmers are named there); web designers are in デザイナー.
  { occupation: "web-developer", code: "1104", ja: "ソフトウェア作成者", en: "Software creators", match: "broader",
    note: "The survey has no web category: web developers who program are counted with all software creators (programmers, in-house system engineers); web designers are counted as designers." },
  // System analysts are named in it, alongside system consultants and IT project managers.
  { occupation: "systems-analyst", code: "1101", ja: "システムコンサルタント・設計者", en: "System consultants and designers", match: "broader",
    note: "System consultants, system analysts and system designers, together with IT project managers." },
  // その他の情報処理・通信技術者: server administrators, system maintenance, information security, IT service managers, telecom engineers.
  { occupation: "systems-administrator", code: "1109", ja: "その他の情報処理・通信技術者", en: "Other IT and communications engineers", match: "broader",
    note: "IT and telecommunications engineers who aren't system designers or software creators: server administrators and system maintenance engineers, together with information security engineers, IT service managers and telecommunications (including LAN) engineers." },
  // Same category: LAN and telecommunications network planning, design and maintenance are named in it.
  { occupation: "network-engineer", code: "1109", ja: "その他の情報処理・通信技術者", en: "Other IT and communications engineers", match: "broader",
    note: "Telecommunications and LAN engineers, together with server administrators, system maintenance and information security engineers and IT service managers." },
  // Same category: information security engineers are named in it.
  { occupation: "security-analyst", code: "1109", ja: "その他の情報処理・通信技術者", en: "Other IT and communications engineers", match: "broader",
    note: "Information security engineers, together with server administrators, system maintenance engineers, IT service managers and telecommunications engineers." },
  // デザイナー: industrial, fashion, commercial, interior, web designers and CG artists.
  { occupation: "graphic-designer", code: "1224", ja: "デザイナー", en: "Designers", match: "broader",
    note: "All designers: graphic and commercial artists together with industrial, fashion, interior, display and web designers and CG artists." },
  // Web designers and CG artists are named in デザイナー; UX/UI is not named, so this is the closest category.
  { occupation: "ux-designer", code: "1224", ja: "デザイナー", en: "Designers", match: "broader",
    note: "All designers, web designers and CG artists among them, together with industrial, fashion, interior and commercial designers." },
  // Only licensed CPAs and tax accountants; in-house accounting staff are 会計事務従事者.
  { occupation: "accountant", code: "1181", ja: "公認会計士，税理士", en: "Certified public accountants and licensed tax accountants", match: "related",
    note: "Licensed professionals only: certified public accountants and certified tax accountants. In-house accounting staff are counted as accounting clerks." },
  // 会計事務従事者: bookkeeping, cash, settlement and procurement clerks, bank counter clerks, estimators.
  { occupation: "bookkeeper", code: "1261", ja: "会計事務従事者", en: "Accounting clerks", match: "broader",
    note: "Accounting and bookkeeping clerks, together with cashiers' offices, bank and post-office counter clerks, procurement clerks and estimators. Payroll clerks are counted with general-affairs staff." },
  // 庶務・人事事務員: general affairs, personnel and payroll clerks; HR professionals aren't a category of their own.
  { occupation: "hr-specialist", code: "1251", ja: "庶務・人事事務員", en: "General affairs and personnel clerks", match: "related",
    note: "Personnel and payroll staff counted together with general-affairs clerks; the survey has no category for HR professionals." },
  // 企画事務員: planners, marketing researchers, product development staff.
  { occupation: "marketing-specialist", code: "1253", ja: "企画事務員", en: "Planning clerical workers", match: "related",
    note: "Planning staff: planners, marketing researchers and product development staff." },
  // 電話応接事務員: call centre operators, telephone appointment setters, switchboard operators, telephone order takers.
  { occupation: "customer-service", code: "1256", ja: "電話応接事務員", en: "Telephone receptionists", match: "broader",
    note: "Call centre operators and telemarketers, together with switchboard operators, telephone surveyors and telephone order takers." },
  // 総合事務員: general office clerks; secretaries (秘書) are a separate, much smaller category.
  { occupation: "administrative-assistant", code: "1257", ja: "総合事務員", en: "General clerical workers", match: "related",
    note: "General office clerks who do a mix of clerical work. Secretaries are counted separately." },
  { occupation: "receptionist", code: "1254", ja: "受付・案内事務員", en: "Reception and guidance clerks", match: "exact" },
  { occupation: "registered-nurse", code: "1133", ja: "看護師", en: "Nurses", match: "exact" },
  // 医師: every physician, specialists and hospital directors who are physicians included.
  { occupation: "doctor", code: "1121", ja: "医師", en: "Physicians", match: "broader",
    note: "All physicians, generalists and specialists, including hospital and clinic directors who are physicians." },
  { occupation: "pharmacist", code: "1124", ja: "薬剤師", en: "Pharmacists", match: "exact" },
  { occupation: "medical-technologist", code: "1143", ja: "臨床検査技師", en: "Clinical laboratory technicians", match: "exact" },
  // One category for four therapies.
  { occupation: "physical-therapist", code: "1144", ja: "理学療法士，作業療法士，言語聴覚士，視能訓練士", en: "Physical, occupational and speech therapists and orthoptists", match: "broader",
    note: "Physical therapists together with occupational therapists, speech therapists and orthoptists." },
  // ISCO 5322 is home-based care; 訪問介護従事者 is home-visit care. Care workers in facilities are 介護職員（医療・福祉施設等）, not used here.
  { occupation: "caregiver", code: "1362", ja: "訪問介護従事者", en: "Home-visit care workers", match: "related",
    note: "Home-visit care workers (home helpers). Care workers in hospitals and care homes, a much larger group, are counted separately." },
  // 高等学校教員 is upper secondary only; lower secondary (junior high) teachers are in 小・中学校教員.
  { occupation: "secondary-teacher", code: "1194", ja: "高等学校教員", en: "Senior high school teachers", match: "related",
    note: "Senior high school teachers only, principals and vice-principals included; junior high school teachers are counted with elementary teachers." },
  // 小・中学校教員: elementary and junior high school teachers together.
  { occupation: "primary-teacher", code: "1192", ja: "小・中学校教員", en: "Elementary and junior high school teachers", match: "broader",
    note: "Elementary and junior high school teachers together, principals and vice-principals included." },
  // The survey splits university teachers into professors, associate professors, and lecturers and assistant professors.
  { occupation: "university-lecturer", code: "1198", ja: "大学講師・助教（高専含む）", en: "University lecturers and assistant professors (incl. colleges of technology)", match: "related",
    note: "Lecturers and assistant professors at universities and colleges of technology; professors and associate professors are counted separately." },
  { occupation: "civil-engineer", code: "1092", ja: "土木技術者", en: "Civil engineers", match: "exact" },
  { occupation: "mechanical-engineer", code: "1073", ja: "機械技術者", en: "Mechanical engineers", match: "exact" },
  // One category for electrical, electronic and telecommunications equipment engineers.
  { occupation: "electrical-engineer", code: "1072", ja: "電気・電子・電気通信技術者（通信ネットワーク技術者を除く）", en: "Electrical, electronic and telecommunications engineers (except network engineers)", match: "broader",
    note: "Electrical engineers together with electronics and telecommunications equipment engineers." },
  { occupation: "electronics-engineer", code: "1072", ja: "電気・電子・電気通信技術者（通信ネットワーク技術者を除く）", en: "Electrical, electronic and telecommunications engineers (except network engineers)", match: "broader",
    note: "Electronics engineers together with electrical and telecommunications equipment engineers." },
  // 建築技術者: architects (建築士) with building services engineers, construction managers and site supervisors.
  { occupation: "architect", code: "1091", ja: "建築技術者", en: "Architectural engineers", match: "broader",
    note: "Architects together with structural and building services engineers, construction managers and site supervisors." },
  // 法務従事者: lawyers, patent attorneys, judicial scriveners, land and house surveyors.
  { occupation: "lawyer", code: "1173", ja: "法務従事者", en: "Legal professionals", match: "broader",
    note: "Lawyers together with patent attorneys, judicial scriveners and land and house investigators." },
  // 電気工事従事者 includes power line and telecommunications cable workers.
  { occupation: "electrician", code: "1671", ja: "電気工事従事者", en: "Electrical construction workers", match: "broader",
    note: "Electricians together with power line, underground cable and telecommunications line workers." },
  { occupation: "plumber", code: "1666", ja: "配管従事者", en: "Pipe fitters and plumbers", match: "exact" },
  { occupation: "welder", code: "1498", ja: "金属溶接・溶断従事者", en: "Metal welders and flame cutters", match: "exact" },
  // 大工 is building carpenters; formwork carpenters and furniture makers are counted elsewhere.
  { occupation: "carpenter", code: "1661", ja: "大工", en: "Carpenters", match: "related",
    note: "Building carpenters (including temple carpenters); formwork carpenters, joiners and furniture makers are counted elsewhere." },
  { occupation: "motor-mechanic", code: "1553", ja: "自動車整備・修理従事者", en: "Automobile maintenance and repair workers", match: "exact" },
  // For-hire large trucks only: smaller for-hire trucks and own-account trucks are separate categories.
  { occupation: "truck-driver", code: "1614", ja: "営業用大型貨物自動車運転者", en: "Large truck drivers (for hire)", match: "related",
    note: "Drivers of large trucks for hire (haulage companies); drivers of smaller trucks for hire and of a company's own trucks are counted separately." },
  // 飲食物調理従事者: cooks and chefs with bartenders and kitchen apprentices.
  { occupation: "cook", code: "1391", ja: "飲食物調理従事者", en: "Cooks", match: "broader",
    note: "Cooks and chefs, including school and canteen cooks, together with bartenders and kitchen apprentices." },
  // 飲食物給仕従事者 includes fast-food and family-restaurant staff.
  { occupation: "waiter", code: "1403", ja: "飲食物給仕従事者", en: "Food and drink service workers", match: "broader",
    note: "Waiting staff together with fast-food and family-restaurant counter staff and sommeliers." },
  // 販売店員 includes cashiers, petrol-station attendants and store managers who mostly buy and sell.
  { occupation: "shop-salesperson", code: "1321", ja: "販売店員", en: "Shop sales staff", match: "broader",
    note: "Shop and department-store sales staff together with cashiers, petrol-station attendants and store managers who mostly buy and sell." },
  { occupation: "security-guard", code: "1453", ja: "警備員", en: "Security guards", match: "exact" },
  { occupation: "cleaner", code: "1711", ja: "ビル・建物清掃員", en: "Building cleaners", match: "exact" },
];

/** Flags that belong to a category whatever the numbers say. */
const PRIVATE_SCHOOLS = "Private schools only: the survey's tables cover private establishments, so teachers at public schools are not in this figure.";
const CATEGORY_FLAGS = { 1192: [PRIVATE_SCHOOLS], 1194: [PRIVATE_SCHOOLS] };

const ESTAT = "https://www.e-stat.go.jp";
const INDEX = `${ESTAT}/stat-search/files?page=1&toukei=00450091&tstat=000001011429`;

/** Text with tags, entities and every kind of space taken out. */
const squeeze = (s) =>
  String(s ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, ""); // \s covers the ideographic space too
/** Full-width digits to ASCII. */
const ascii = (s) => s.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0));

/** The classification nodes on an e-Stat file index page: their tclass ids and names. */
function nodes(html) {
  const out = [];
  for (const m of html.matchAll(/data-key1="tclass1"\s+data-value1="(\d+)"(?:\s+data-key2="tclass2"\s+data-value2="(\d+)")?(?:\s+data-key3="tclass3"\s+data-value3="(\d+)")?\s*>/g)) {
    const rest = html.slice(m.index + m[0].length, m.index + m[0].length + 3000);
    const name = squeeze(rest.slice(0, rest.indexOf("[")));
    if (name) out.push({ tclass1: m[1], tclass2: m[2] ?? null, tclass3: m[3] ?? null, name });
  }
  // a node appears more than once on a page (its heading and its list item)
  const seen = new Map(out.map((n) => [[n.tclass1, n.tclass2, n.tclass3].join("/"), n]));
  for (const [key, n] of seen) if (out.some((o) => [o.tclass1, o.tclass2, o.tclass3].join("/") === key && o.name !== n.name)) throw new Error(`e-Stat: node ${key} has two names`);
  return [...seen.values()];
}

/**
 * The files listed on an e-Stat datalist page: table number, title, statInfId,
 * Excel kind, date. A table published in parts is listed once with its title
 * and then part by part (each part's own line, e.g. "（管理的職業従事者～…）"),
 * the later parts without number or title: they inherit them.
 */
function files(html) {
  let table = null;
  return [...html.matchAll(/<article class="stat-dataset_list-item">([\s\S]*?)<\/article>/g)].map(([, a]) => {
    const number = squeeze(/表番号(?:&nbsp;|\s)*<\/span>\s*<span>([^<]*)<\/span>/.exec(a)?.[1]);
    const heading = squeeze(/<div>\s*<span>([^<]*)<\/span>\s*<\/div>/.exec(a)?.[1]);
    const link = squeeze(/class="stat-link_text[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(a)?.[1]);
    if (number) table = { number, heading };
    else if (!table) throw new Error("e-Stat: a listed file without a table number");
    const excel = /file-download\?statInfId=(\d+)&(?:amp;)?fileKind=(\d+)"[^>]*data-file_type="EXCEL/.exec(a);
    const date = /公開（更新）日(?:&nbsp;|\s|<\/span>)*(\d{4}-\d{2}-\d{2})/.exec(a)?.[1];
    return { number: table.number, title: table.heading + link, id: excel?.[1], kind: excel?.[2], date };
  });
}

function one(list, what, test) {
  const found = list.filter(test);
  if (found.length !== 1) throw new Error(`e-Stat: expected one ${what}, found ${found.length}`);
  return found[0];
}

/** The edition to read and the e-Stat files for its tables. */
async function discover() {
  const editions = nodes(await download(INDEX, { as: "text" }))
    .filter((n) => !n.tclass2)
    .map((n) => {
      const m = /^■?令和(元|[0-9０-９]+)年賃金構造基本統計調査$/.exec(n.name);
      return m && { ...n, reiwa: m[1] === "元" ? 1 : Number(ascii(m[1])) };
    })
    .filter(Boolean);
  if (!editions.length) throw new Error("e-Stat: no 令和 editions of the survey listed");
  const edition = EDITION ? one(editions, `令和${EDITION}年 edition`, (e) => e.reiwa === EDITION) : editions.reduce((a, b) => (b.reiwa > a.reiwa ? b : a));
  const page = `${INDEX}&cycle=0&tclass1=${edition.tclass1}`;
  const inside = nodes(await download(page, { as: "text" })).filter((n) => n.tclass1 === edition.tclass1);
  const ordinary = one(inside, "一般労働者 group", (n) => n.tclass2 && !n.tclass3 && n.name === "一般労働者");
  const errors = one(inside, "標準誤差率 group", (n) => n.tclass2 && !n.tclass3 && n.name === "標準誤差率");
  const occupations = one(inside, "一般労働者 → 職種 group", (n) => n.tclass2 === ordinary.tclass2 && n.tclass3 && n.name === "職種");

  const listing = `${INDEX}&cycle=0&layout=datalist&tclass1=${edition.tclass1}&tclass2=${ordinary.tclass2}&tclass3=${occupations.tclass3}&tclass4val=0`;
  const tables = files(await download(listing, { as: "text" }));
  const errorList = files(await download(`${INDEX}&cycle=0&layout=datalist&tclass1=${edition.tclass1}&tclass2=${errors.tclass2}&tclass3val=0`, { as: "text" }));
  const pick = (list, number, title) => {
    const found = list.filter((f) => f.number === number && f.title.startsWith(title));
    if (!found.length || found.some((f) => !f.id || f.kind !== "4")) throw new Error(`e-Stat: table ${number} (${title}) not found as Excel`);
    return found;
  };
  const [main] = pick(tables, "1", "職種（小分類）別きまって支給する現金給与額、所定内給与額及び年間賞与その他特別給与額（産業計）");
  const spread = pick(tables, "17", "職種（小分類）、所定内給与額階級別労働者数及び所定内給与額の分布特性値（産業計）");
  const [error] = pick(errorList, "4", "職種（小分類）別所定内給与額及び所定内給与額の標準誤差率（役職者を含む）");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(main.date ?? "")) throw new Error("e-Stat: no publication date for table 1");
  return { reiwa: edition.reiwa, year: 2018 + edition.reiwa, listing, main, spread, error };
}

const fileUrl = (f) => `${ESTAT}/stat-search/file-download?statInfId=${f.id}&fileKind=${f.kind}`;

/** The one sheet of a downloaded table, checked to be the edition asked for. */
async function sheet(file, reiwa) {
  const book = workbook(await download(fileUrl(file)));
  if (book.size !== 1) throw new Error(`table ${file.number}: expected one sheet, found ${book.size}`);
  const rows = [...book.values()][0]();
  const head = rows.slice(0, 6).flat().map(squeeze).join("|");
  if (!head.includes(`令和${reiwa}年賃金構造基本統計調査`) && !ascii(head).includes(`令和${reiwa}年賃金構造基本統計調査`)) throw new Error(`table ${file.number}: not the 令和${reiwa}年 edition`);
  return rows;
}

const num = (v, what) => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${what}: expected a number, found ${JSON.stringify(v)}`);
  return v;
};
/** 千円 with one decimal → yen, exactly. */
const yen = (v, what) => Math.round(num(v, what) * 1000);

/** 第1表: per occupation, both sexes, enterprises of 10+ (企業規模計). */
function readMain(rows) {
  const h = rows.findIndex((r) => squeeze(r[3]) === "企業規模計（10人以上）");
  if (h < 0) throw new Error("table 1: no 企業規模計（10人以上） column group");
  const names = [3, 4, 5, 6, 7, 8, 9, 10].map((c) => squeeze(rows[h + 1][c]) || squeeze(rows[h + 2][c]));
  const units = [3, 4, 5, 6, 7, 8, 9, 10].map((c) => squeeze(rows[h + 3][c]));
  const want = ["年齢", "勤続年数", "所定内実労働時間数", "超過実労働時間数", "きまって支給する現金給与額", "所定内給与額", "年間賞与その他特別給与額", "労働者数"];
  const unitWant = ["歳", "年", "時間", "時間", "千円", "千円", "千円", "十人"];
  if (names.join() !== want.join() || units.join() !== unitWant.join()) throw new Error(`table 1: unexpected columns ${names.join()} / ${units.join()}`);
  const out = new Map();
  let sex = null;
  for (const r of rows.slice(h + 4)) {
    const lines = String(r[1] ?? "").split(/\r?\n/).map(squeeze).filter(Boolean);
    if (!lines.length) continue;
    if (lines.length > 1) sex = lines[0];
    if (sex !== "男女計") continue;
    const name = lines.at(-1);
    if (out.has(name)) throw new Error(`table 1: ${name} listed twice`);
    out.set(name, {
      contractual: r[7] === "-" ? null : yen(r[7], `table 1 ${name}`),
      scheduled: r[8] === "-" ? null : yen(r[8], `table 1 ${name}`),
      bonus: r[9] === "-" ? null : yen(r[9], `table 1 ${name}`),
      workers: r[10] === "-" ? 0 : num(r[10], `table 1 ${name}`) * 10,
    });
  }
  if (out.size < 140) throw new Error(`table 1: only ${out.size} occupations for 男女計`);
  return out;
}

const SPREAD = { "第1・十分位数(千円)": "p10", "第1・四分位数(千円)": "p25", "中位数(千円)": "median", "第3・四分位数(千円)": "p75", "第9・十分位数(千円)": "p90" };

/** 第17表 (in parts): the distribution of 所定内給与額 per occupation, both sexes, enterprises of 10+. */
function readSpread(rows, out) {
  const sexes = new Set(rows[4]?.slice(3).map(squeeze).filter((s) => s && !s.startsWith("単位")));
  if (sexes.size !== 1 || !sexes.has("男女計")) throw new Error(`table 17: expected 男女計 only, found ${[...sexes].join()}`);
  const h = rows.findIndex((r) => squeeze(r[1]) === "区分");
  const total = rows.findIndex((r, i) => i > h && squeeze(r[1]) === "企業規模計(10人以上)");
  if (h < 0 || total !== h + 1) throw new Error("table 17: no 企業規模計(10人以上) block under the header");
  const block = [];
  for (const r of rows.slice(total + 1)) {
    const label = squeeze(r[1]);
    if (/人/.test(label) && !/千円/.test(label)) break; // the next enterprise size
    block.push([label, r]);
  }
  const found = block.filter(([l]) => l in SPREAD);
  if (found.length !== 5) throw new Error(`table 17: expected five distribution rows, found ${found.map(([l]) => l).join()}`);
  rows[h].forEach((cell, c) => {
    const name = squeeze(cell);
    if (c < 3 || !name) return;
    if (out.has(name)) throw new Error(`table 17: ${name} listed twice`);
    const values = {};
    for (const [label, r] of found) if (r[c] !== "-" && r[c] !== null) values[SPREAD[label]] = yen(r[c], `table 17 ${name}`);
    out.set(name, { workers: rows[total][c] === "-" ? 0 : num(rows[total][c], `table 17 ${name}`) * 10, values });
  });
}

/** 誤差率表4: the 所定内給与額 mean and its standard error rate, both sexes. */
function readErrors(rows) {
  const h = rows.findIndex((r) => squeeze(r[10]) === "男女計");
  if (h < 0 || squeeze(rows[h + 1][12]) !== "誤差率" || squeeze(rows[h + 2][10]) !== "千円" || squeeze(rows[h + 2][12]) !== "％") throw new Error("error table: unexpected header");
  const out = new Map();
  for (const r of rows.slice(h + 3)) {
    const name = squeeze(r[8]);
    if (!name) continue;
    if (out.has(name)) throw new Error(`error table: ${name} listed twice`);
    out.set(name, { scheduled: r[10] === "-" ? null : yen(r[10], `error table ${name}`), star: squeeze(r[11]) === "*", rate: typeof r[12] === "number" ? r[12] : null });
  }
  return out;
}

export async function collect({ retrieved }) {
  const found = await discover();
  const { year, reiwa } = found;
  const main = readMain(await sheet(found.main, reiwa));
  const spread = new Map();
  for (const part of found.spread) readSpread(await sheet(part, reiwa), spread);
  const errors = readErrors(await sheet(found.error, reiwa));

  const id = `mhlw-wage-structure-${year}`;
  const records = [];
  for (const m of MAP) {
    const name = squeeze(m.ja);
    const row = main.get(name);
    const dist = spread.get(name);
    const err = errors.get(name);
    if (!row || !dist || !err) throw new Error(`${m.code} ${m.ja} (for ${m.occupation}) is missing from ${!row ? "table 1" : !dist ? "table 17" : "the error table"}`);
    // the three tables describe the same people: they must agree
    if (dist.workers !== row.workers) throw new Error(`${m.ja}: table 17 counts ${dist.workers} workers, table 1 ${row.workers}`);
    if (err.scheduled !== row.scheduled) throw new Error(`${m.ja}: the error table says ${err.scheduled} yen, table 1 ${row.scheduled}`);
    const flags = [...(CATEGORY_FLAGS[m.code] ?? [])];
    if (err.star) flags.push(`MHLW marks this estimate with "*": a very small sample, or a standard error of 10% or more on the mean scheduled earnings${err.rate !== null ? ` (${err.rate}%)` : ""}.`);
    else if (err.rate !== null && err.rate >= 5) flags.push(`Less precise: MHLW puts the standard error of the mean scheduled earnings at ${err.rate}%.`);
    const base = {
      occupation: m.occupation,
      source: id,
      code: { code: m.code, title: `${m.ja} (${m.en})` },
      match: m.match,
      ...(m.note ? { matchNote: m.note } : {}),
      area: { level: "national", code: "JP", name: "Japan" },
      industry: null,
      ...(row.workers > 0 ? { count: { n: row.workers, of: "employment" } } : {}),
      flags,
    };
    if (row.scheduled !== null) records.push({ ...base, definition: "jp-scheduled", per: "month", values: { mean: row.scheduled, ...dist.values } });
    if (row.contractual !== null) records.push({ ...base, definition: "jp-contractual", per: "month", values: { mean: row.contractual } });
    if (BONUS && row.bonus !== null) records.push({ ...base, definition: "jp-bonus", per: "year", values: { mean: row.bonus } });
  }

  const source = {
    id,
    title: `令和${reiwa}年賃金構造基本統計調査 (Basic Survey on Wage Structure ${year}), occupation tables for ordinary workers`,
    publisher: "Ministry of Health, Labour and Welfare (厚生労働省), Japan",
    url: found.listing,
    data: [found.main, ...found.spread, found.error].map(fileUrl),
    licence: "Government of Japan Standard Terms of Use (Version 2.0), as e-Stat's terms of use; compatible with CC BY 4.0",
    licenceUrl: "https://www.e-stat.go.jp/en/terms-of-use",
    attribution:
      "Source: Basic Survey on Wage Structure (Ministry of Health, Labour and Welfare), Portal Site of Official Statistics of Japan (https://www.e-stat.go.jp/). Created by editing the Basic Survey on Wage Structure (Ministry of Health, Labour and Welfare). " +
      "出典：「賃金構造基本統計調査」（厚生労働省）、政府統計の総合窓口(e-Stat)（https://www.e-stat.go.jp/）。「賃金構造基本統計調査」（厚生労働省）を加工して作成",
    period: `${year}-06`,
    published: found.main.date,
    retrieved,
    classification: "The survey's own occupation groups (集計職種区分, 144 occupations, with four-digit codes), MHLW",
    definitions: [
      {
        id: "jp-scheduled",
        says: `所定内給与額 (scheduled cash earnings): what was paid for June ${year} under the employment contract or work rules, before tax and social insurance, without overtime, late-night, holiday, on-call and shift pay. Base pay and regular allowances (job, attendance, commuting, family) are in it; bonuses and pay in kind are not.`,
        includes: "base-allowances",
        bonuses: false,
        overtime: false,
        who: "Ordinary (full-time) employees of private establishments in enterprises of 10 or more employees, both sexes, all ages, all industries surveyed; regular and non-regular staff alike, foreign workers included.",
      },
      {
        id: "jp-contractual",
        says: `きまって支給する現金給与額 (contractual cash earnings): everything paid for June ${year} under the employment contract or work rules, before tax and social insurance: base pay, regular allowances and overtime, late-night, holiday, on-call and shift pay. Bonuses and pay in kind are not in it.`,
        includes: "gross-cash",
        bonuses: false,
        overtime: true,
        who: "Ordinary (full-time) employees of private establishments in enterprises of 10 or more employees, both sexes, all ages, all industries surveyed; regular and non-regular staff alike, foreign workers included.",
      },
      BONUS && {
        id: "jp-bonus",
        says: `年間賞与その他特別給与額 (annual special cash earnings): only the bonuses, term-end allowances and other special payments made in calendar ${year - 1}, not a year's pay. For someone hired during ${year - 1}, the year from their start date (or to June ${year}). Add it to twelve months of pay to see a year; MHLW publishes no annual total.`,
        includes: "bonus-only",
        bonuses: true,
        overtime: false,
        who: "Ordinary (full-time) employees of private establishments in enterprises of 10 or more employees as of June, both sexes, all ages, all industries surveyed; regular and non-regular staff alike, foreign workers included.",
      },
    ].filter(Boolean),
    notes: [
      "Figures are means per worker, published in thousands of yen to one decimal (rounded to the nearest 100 yen) and stored here in yen (×1000, exact). The scheduled-earnings deciles, quartiles and median come from the same survey's distribution table (第17表) for the same workers.",
      BONUS
        ? `Monthly figures are for June ${year}; the bonus figure is for calendar ${year - 1}. MHLW publishes no annual total: twelve times a June month plus the bonus is an approximation of a year, not a published figure.`
        : `Monthly figures are for June ${year} and leave out bonuses, which in Japan are often a large part of a year's pay. The survey publishes each occupation's mean bonus for ${year - 1} separately; MHLW publishes no annual total, and none is computed here.`,
      "Private establishments only: the tables leave out public establishments, so teachers at public schools and staff of public hospitals, for example, are not in them. Enterprises of 5–9 employees are left out of the totals.",
      "Ordinary workers are those on the establishment's general scheduled hours (part-time workers are left out), counted only if they worked at least 18 days in June at 5 or more scheduled hours a day and earned at least 50,000 yen in scheduled earnings.",
      "Counts are MHLW's weighted estimates of workers (published in tens, rounded), not the number of people sampled. About 80,000 establishments and 1.7 million employees are sampled; small occupations carry large sampling errors, flagged from MHLW's standard error table.",
      "Occupations are the survey's own groups (MHLW's 「役職及び職種解説」 says what each includes); English titles follow MHLW's own translation table where it reads well.",
    ],
  };
  return { sources: [source], records };
}
