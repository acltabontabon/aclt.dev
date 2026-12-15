// Exchange rates and purchasing power parities for /underpaid, from the
// World Bank's World Development Indicators API (CC BY 4.0):
//
//   PA.NUS.FCRF     official exchange rate, local currency per US$, period average
//   PA.NUS.PRVT.PP  PPP conversion factor, private consumption, local currency per international $
//
// Annual averages, so a salary observed in a year is converted at that year's
// rate, never today's. Written to src/skills/underpaid/data/rates.json by
// scripts/salaries.mjs.
import { download } from "./xlsx.mjs";
import { MARKETS } from "./schema.mjs";

const ISO3 = { PH: "PHL", SG: "SGP", US: "USA", GB: "GBR", AU: "AUS", CA: "CAN", JP: "JPN" };
const FIRST = 2015;

const INDICATORS = [
  {
    key: "fx",
    id: "PA.NUS.FCRF",
    title: "Official exchange rate (LCU per US$, period average)",
    says: "The annual average of the official exchange rate, in local currency per US dollar.",
  },
  {
    key: "ppp",
    id: "PA.NUS.PRVT.PP",
    title: "PPP conversion factor, households and NPISHs Final consumption expenditure (LCU per international $)",
    says: "How many units of local currency buy what one US dollar buys in the United States, for household consumption as a whole. A country average, not anyone's cost of living.",
  },
];

/** A rate that is a number, positive and finite, or nothing. */
const rate = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

export async function collectRates({ retrieved }) {
  const countries = Object.values(ISO3).join(";");
  const sources = [];
  const series = {};
  for (const ind of INDICATORS) {
    const url = `https://api.worldbank.org/v2/country/${countries}/indicator/${ind.id}?format=json&date=${FIRST}:${new Date().getUTCFullYear()}&per_page=1000`;
    const body = await download(url, { as: "json" });
    if (!Array.isArray(body) || !Array.isArray(body[1])) throw new Error(`${ind.id}: unexpected response`);
    const table = {};
    for (const row of body[1]) {
      const market = Object.keys(ISO3).find((m) => ISO3[m] === row.countryiso3code);
      const value = rate(row.value);
      if (!market || value === null || !/^\d{4}$/.test(row.date)) continue;
      (table[MARKETS[market]] ??= {})[row.date] = value;
    }
    for (const [m, currency] of Object.entries(MARKETS)) {
      if (!table[currency] || Object.keys(table[currency]).length === 0) throw new Error(`${ind.id}: nothing for ${m}`);
    }
    if (table.USD && Object.values(table.USD).some((v) => v !== 1)) throw new Error(`${ind.id}: the US dollar should be 1`);
    series[ind.key] = table;
    sources.push({
      id: ind.id,
      title: ind.title,
      says: ind.says,
      publisher: "World Bank, World Development Indicators",
      url: `https://data.worldbank.org/indicator/${ind.id}`,
      licence: "CC BY 4.0",
      licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
      updated: typeof body[0]?.lastupdated === "string" ? body[0].lastupdated : null,
      retrieved,
    });
  }
  return { sources, fx: series.fx, ppp: series.ppp };
}
