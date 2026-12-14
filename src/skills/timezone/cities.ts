import { canonicalZone, sameZone } from "./zones";

/**
 * Places a visitor is likely to type, mapped to IANA zones. Curated, small,
 * and shipped with the code: no lookups over the network. Anything else can
 * be typed as an IANA name (Europe/Paris) or UTC±n.
 */

export interface City {
  name: string;
  zone: string;
  country: string;
  aliases?: string[];
}

export const CITIES: City[] = [
  // Southeast Asia
  { name: "Manila", zone: "Asia/Manila", country: "Philippines", aliases: ["mnl", "metro manila", "quezon city", "makati", "bgc", "taguig", "pasig", "philippines", "ph"] },
  { name: "Cebu", zone: "Asia/Manila", country: "Philippines", aliases: ["cebu city"] },
  { name: "Davao", zone: "Asia/Manila", country: "Philippines", aliases: ["davao city"] },
  { name: "Singapore", zone: "Asia/Singapore", country: "Singapore", aliases: ["sg", "sgp"] },
  { name: "Kuala Lumpur", zone: "Asia/Kuala_Lumpur", country: "Malaysia", aliases: ["kl", "malaysia"] },
  { name: "Jakarta", zone: "Asia/Jakarta", country: "Indonesia" },
  { name: "Bali", zone: "Asia/Makassar", country: "Indonesia", aliases: ["denpasar"] },
  { name: "Bangkok", zone: "Asia/Bangkok", country: "Thailand", aliases: ["bkk", "thailand"] },
  { name: "Ho Chi Minh City", zone: "Asia/Ho_Chi_Minh", country: "Vietnam", aliases: ["hcmc", "saigon", "ho chi minh"] },
  { name: "Hanoi", zone: "Asia/Ho_Chi_Minh", country: "Vietnam", aliases: ["vietnam"] },
  { name: "Phnom Penh", zone: "Asia/Phnom_Penh", country: "Cambodia" },
  { name: "Yangon", zone: "Asia/Yangon", country: "Myanmar", aliases: ["rangoon"] },
  // East Asia
  { name: "Hong Kong", zone: "Asia/Hong_Kong", country: "Hong Kong", aliases: ["hk", "hkg"] },
  { name: "Taipei", zone: "Asia/Taipei", country: "Taiwan", aliases: ["taiwan"] },
  { name: "Shanghai", zone: "Asia/Shanghai", country: "China", aliases: ["china"] },
  { name: "Beijing", zone: "Asia/Shanghai", country: "China", aliases: ["peking"] },
  { name: "Shenzhen", zone: "Asia/Shanghai", country: "China" },
  { name: "Tokyo", zone: "Asia/Tokyo", country: "Japan", aliases: ["japan", "tyo"] },
  { name: "Osaka", zone: "Asia/Tokyo", country: "Japan" },
  { name: "Seoul", zone: "Asia/Seoul", country: "South Korea", aliases: ["korea", "south korea"] },
  { name: "Ulaanbaatar", zone: "Asia/Ulaanbaatar", country: "Mongolia" },
  // South and Central Asia
  { name: "Mumbai", zone: "Asia/Kolkata", country: "India", aliases: ["bombay", "india"] },
  { name: "Delhi", zone: "Asia/Kolkata", country: "India", aliases: ["new delhi"] },
  { name: "Bengaluru", zone: "Asia/Kolkata", country: "India", aliases: ["bangalore"] },
  { name: "Chennai", zone: "Asia/Kolkata", country: "India", aliases: ["madras"] },
  { name: "Hyderabad", zone: "Asia/Kolkata", country: "India" },
  { name: "Pune", zone: "Asia/Kolkata", country: "India" },
  { name: "Kolkata", zone: "Asia/Kolkata", country: "India", aliases: ["calcutta"] },
  { name: "Karachi", zone: "Asia/Karachi", country: "Pakistan", aliases: ["pakistan"] },
  { name: "Lahore", zone: "Asia/Karachi", country: "Pakistan" },
  { name: "Dhaka", zone: "Asia/Dhaka", country: "Bangladesh", aliases: ["bangladesh"] },
  { name: "Kathmandu", zone: "Asia/Kathmandu", country: "Nepal", aliases: ["nepal"] },
  { name: "Colombo", zone: "Asia/Colombo", country: "Sri Lanka", aliases: ["sri lanka"] },
  { name: "Tashkent", zone: "Asia/Tashkent", country: "Uzbekistan" },
  { name: "Almaty", zone: "Asia/Almaty", country: "Kazakhstan" },
  // Middle East
  { name: "Dubai", zone: "Asia/Dubai", country: "UAE", aliases: ["uae", "dxb"] },
  { name: "Abu Dhabi", zone: "Asia/Dubai", country: "UAE" },
  { name: "Doha", zone: "Asia/Qatar", country: "Qatar", aliases: ["qatar"] },
  { name: "Riyadh", zone: "Asia/Riyadh", country: "Saudi Arabia", aliases: ["saudi arabia"] },
  { name: "Jeddah", zone: "Asia/Riyadh", country: "Saudi Arabia" },
  { name: "Kuwait City", zone: "Asia/Kuwait", country: "Kuwait", aliases: ["kuwait"] },
  { name: "Tehran", zone: "Asia/Tehran", country: "Iran", aliases: ["iran"] },
  { name: "Tel Aviv", zone: "Asia/Jerusalem", country: "Israel", aliases: ["israel"] },
  { name: "Jerusalem", zone: "Asia/Jerusalem", country: "Israel" },
  { name: "Istanbul", zone: "Europe/Istanbul", country: "Türkiye", aliases: ["turkey", "turkiye"] },
  { name: "Baku", zone: "Asia/Baku", country: "Azerbaijan" },
  { name: "Tbilisi", zone: "Asia/Tbilisi", country: "Georgia" },
  // Oceania
  { name: "Sydney", zone: "Australia/Sydney", country: "Australia", aliases: ["syd"] },
  { name: "Melbourne", zone: "Australia/Melbourne", country: "Australia", aliases: ["mel"] },
  { name: "Brisbane", zone: "Australia/Brisbane", country: "Australia" },
  { name: "Perth", zone: "Australia/Perth", country: "Australia" },
  { name: "Adelaide", zone: "Australia/Adelaide", country: "Australia" },
  { name: "Darwin", zone: "Australia/Darwin", country: "Australia" },
  { name: "Hobart", zone: "Australia/Hobart", country: "Australia" },
  { name: "Auckland", zone: "Pacific/Auckland", country: "New Zealand", aliases: ["new zealand", "nz", "akl"] },
  { name: "Wellington", zone: "Pacific/Auckland", country: "New Zealand" },
  { name: "Suva", zone: "Pacific/Fiji", country: "Fiji", aliases: ["fiji"] },
  { name: "Port Moresby", zone: "Pacific/Port_Moresby", country: "Papua New Guinea" },
  { name: "Guam", zone: "Pacific/Guam", country: "Guam" },
  { name: "Honolulu", zone: "Pacific/Honolulu", country: "United States", aliases: ["hawaii"] },
  // Europe
  { name: "London", zone: "Europe/London", country: "United Kingdom", aliases: ["uk", "lon", "england", "united kingdom"] },
  { name: "Manchester", zone: "Europe/London", country: "United Kingdom" },
  { name: "Edinburgh", zone: "Europe/London", country: "United Kingdom", aliases: ["scotland"] },
  { name: "Dublin", zone: "Europe/Dublin", country: "Ireland", aliases: ["ireland"] },
  { name: "Lisbon", zone: "Europe/Lisbon", country: "Portugal", aliases: ["portugal", "lisboa"] },
  { name: "Madrid", zone: "Europe/Madrid", country: "Spain", aliases: ["spain"] },
  { name: "Barcelona", zone: "Europe/Madrid", country: "Spain" },
  { name: "Paris", zone: "Europe/Paris", country: "France", aliases: ["france"] },
  { name: "Brussels", zone: "Europe/Brussels", country: "Belgium", aliases: ["belgium"] },
  { name: "Amsterdam", zone: "Europe/Amsterdam", country: "Netherlands", aliases: ["netherlands", "ams"] },
  { name: "Berlin", zone: "Europe/Berlin", country: "Germany", aliases: ["germany"] },
  { name: "Munich", zone: "Europe/Berlin", country: "Germany", aliases: ["münchen", "munchen"] },
  { name: "Frankfurt", zone: "Europe/Berlin", country: "Germany" },
  { name: "Zurich", zone: "Europe/Zurich", country: "Switzerland", aliases: ["zürich", "switzerland"] },
  { name: "Geneva", zone: "Europe/Zurich", country: "Switzerland" },
  { name: "Vienna", zone: "Europe/Vienna", country: "Austria", aliases: ["wien", "austria"] },
  { name: "Prague", zone: "Europe/Prague", country: "Czechia" },
  { name: "Warsaw", zone: "Europe/Warsaw", country: "Poland", aliases: ["poland"] },
  { name: "Budapest", zone: "Europe/Budapest", country: "Hungary" },
  { name: "Copenhagen", zone: "Europe/Copenhagen", country: "Denmark", aliases: ["denmark"] },
  { name: "Stockholm", zone: "Europe/Stockholm", country: "Sweden", aliases: ["sweden"] },
  { name: "Oslo", zone: "Europe/Oslo", country: "Norway", aliases: ["norway"] },
  { name: "Helsinki", zone: "Europe/Helsinki", country: "Finland", aliases: ["finland"] },
  { name: "Tallinn", zone: "Europe/Tallinn", country: "Estonia" },
  { name: "Riga", zone: "Europe/Riga", country: "Latvia" },
  { name: "Vilnius", zone: "Europe/Vilnius", country: "Lithuania" },
  { name: "Rome", zone: "Europe/Rome", country: "Italy", aliases: ["italy", "roma"] },
  { name: "Milan", zone: "Europe/Rome", country: "Italy", aliases: ["milano"] },
  { name: "Athens", zone: "Europe/Athens", country: "Greece", aliases: ["greece"] },
  { name: "Belgrade", zone: "Europe/Belgrade", country: "Serbia" },
  { name: "Sofia", zone: "Europe/Sofia", country: "Bulgaria" },
  { name: "Bucharest", zone: "Europe/Bucharest", country: "Romania" },
  { name: "Kyiv", zone: "Europe/Kiev", country: "Ukraine", aliases: ["kiev", "ukraine"] },
  { name: "Moscow", zone: "Europe/Moscow", country: "Russia" },
  { name: "Reykjavik", zone: "Atlantic/Reykjavik", country: "Iceland", aliases: ["iceland"] },
  // Africa
  { name: "Cairo", zone: "Africa/Cairo", country: "Egypt", aliases: ["egypt"] },
  { name: "Casablanca", zone: "Africa/Casablanca", country: "Morocco", aliases: ["morocco"] },
  { name: "Algiers", zone: "Africa/Algiers", country: "Algeria" },
  { name: "Tunis", zone: "Africa/Tunis", country: "Tunisia" },
  { name: "Lagos", zone: "Africa/Lagos", country: "Nigeria", aliases: ["nigeria"] },
  { name: "Accra", zone: "Africa/Accra", country: "Ghana", aliases: ["ghana"] },
  { name: "Dakar", zone: "Africa/Dakar", country: "Senegal" },
  { name: "Nairobi", zone: "Africa/Nairobi", country: "Kenya", aliases: ["kenya"] },
  { name: "Addis Ababa", zone: "Africa/Addis_Ababa", country: "Ethiopia" },
  { name: "Johannesburg", zone: "Africa/Johannesburg", country: "South Africa", aliases: ["joburg", "south africa"] },
  { name: "Cape Town", zone: "Africa/Johannesburg", country: "South Africa" },
  // North America
  { name: "New York", zone: "America/New_York", country: "United States", aliases: ["nyc", "ny", "new york city", "manhattan", "brooklyn"] },
  { name: "Boston", zone: "America/New_York", country: "United States" },
  { name: "Washington", zone: "America/New_York", country: "United States", aliases: ["washington dc", "dc"] },
  { name: "Philadelphia", zone: "America/New_York", country: "United States" },
  { name: "Atlanta", zone: "America/New_York", country: "United States" },
  { name: "Miami", zone: "America/New_York", country: "United States" },
  { name: "Toronto", zone: "America/Toronto", country: "Canada" },
  { name: "Montreal", zone: "America/Toronto", country: "Canada", aliases: ["montréal"] },
  { name: "Halifax", zone: "America/Halifax", country: "Canada" },
  { name: "St. John's", zone: "America/St_Johns", country: "Canada", aliases: ["st johns", "saint johns", "newfoundland"] },
  { name: "Chicago", zone: "America/Chicago", country: "United States", aliases: ["chi"] },
  { name: "Dallas", zone: "America/Chicago", country: "United States" },
  { name: "Houston", zone: "America/Chicago", country: "United States" },
  { name: "Austin", zone: "America/Chicago", country: "United States" },
  { name: "Minneapolis", zone: "America/Chicago", country: "United States" },
  { name: "Winnipeg", zone: "America/Winnipeg", country: "Canada" },
  { name: "Mexico City", zone: "America/Mexico_City", country: "Mexico", aliases: ["cdmx", "mexico"] },
  { name: "Guadalajara", zone: "America/Mexico_City", country: "Mexico" },
  { name: "Monterrey", zone: "America/Monterrey", country: "Mexico" },
  { name: "Denver", zone: "America/Denver", country: "United States" },
  { name: "Salt Lake City", zone: "America/Denver", country: "United States", aliases: ["slc"] },
  { name: "Calgary", zone: "America/Edmonton", country: "Canada" },
  { name: "Edmonton", zone: "America/Edmonton", country: "Canada" },
  { name: "Phoenix", zone: "America/Phoenix", country: "United States", aliases: ["arizona"] },
  { name: "Los Angeles", zone: "America/Los_Angeles", country: "United States", aliases: ["la", "lax", "california"] },
  { name: "San Francisco", zone: "America/Los_Angeles", country: "United States", aliases: ["sf", "sfo", "bay area"] },
  { name: "San Jose", zone: "America/Los_Angeles", country: "United States", aliases: ["silicon valley"] },
  { name: "Seattle", zone: "America/Los_Angeles", country: "United States", aliases: ["sea"] },
  { name: "Portland", zone: "America/Los_Angeles", country: "United States" },
  { name: "Las Vegas", zone: "America/Los_Angeles", country: "United States", aliases: ["vegas"] },
  { name: "Vancouver", zone: "America/Vancouver", country: "Canada" },
  { name: "Anchorage", zone: "America/Anchorage", country: "United States", aliases: ["alaska"] },
  // Central America and the Caribbean
  { name: "Guatemala City", zone: "America/Guatemala", country: "Guatemala" },
  { name: "Panama City", zone: "America/Panama", country: "Panama", aliases: ["panama"] },
  { name: "Havana", zone: "America/Havana", country: "Cuba" },
  { name: "Santo Domingo", zone: "America/Santo_Domingo", country: "Dominican Republic" },
  { name: "San Juan", zone: "America/Puerto_Rico", country: "Puerto Rico", aliases: ["puerto rico"] },
  // South America
  { name: "Bogotá", zone: "America/Bogota", country: "Colombia", aliases: ["bogota", "colombia"] },
  { name: "Lima", zone: "America/Lima", country: "Peru", aliases: ["peru"] },
  { name: "Quito", zone: "America/Guayaquil", country: "Ecuador" },
  { name: "Caracas", zone: "America/Caracas", country: "Venezuela" },
  { name: "Santiago", zone: "America/Santiago", country: "Chile", aliases: ["chile"] },
  { name: "Buenos Aires", zone: "America/Argentina/Buenos_Aires", country: "Argentina", aliases: ["argentina"] },
  { name: "Montevideo", zone: "America/Montevideo", country: "Uruguay" },
  { name: "São Paulo", zone: "America/Sao_Paulo", country: "Brazil", aliases: ["sao paulo", "brazil"] },
  { name: "Rio de Janeiro", zone: "America/Sao_Paulo", country: "Brazil", aliases: ["rio"] },
];

/** Lower case, accents removed, punctuation as spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const INDEX = new Map<string, City>();
for (const city of CITIES) {
  for (const key of [city.name, ...(city.aliases ?? [])]) {
    const k = normalize(key);
    if (!INDEX.has(k)) INDEX.set(k, city);
  }
}

/** The longest name any entry has, in words. */
const MAX_WORDS = Math.max(...[...INDEX.keys()].map((k) => k.split(" ").length));

export interface Place {
  /** What to show: "New York", "Europe/Paris", "UTC". */
  label: string;
  zone: string;
  /** What to remember: the city name or the zone. */
  key: string;
  country?: string;
}

function cityPlace(city: City): Place {
  return { label: city.name, zone: city.zone, key: city.name, country: city.country };
}

/** "UTC", "GMT", "Z", "UTC+8", "GMT-5" → a zone. Whole hours only (Etc/GMT has no others). */
function utcPlace(word: string): Place | undefined {
  const m = /^(?:utc|gmt|z)(?:([+-])(\d{1,2})(?::?00)?)?$/i.exec(word);
  if (!m) return undefined;
  if (!m[1]) return { label: "UTC", zone: "UTC", key: "UTC" };
  const hours = Number(m[2]);
  if (hours === 0) return { label: "UTC", zone: "UTC", key: "UTC" };
  if (hours > 14 || (m[1] === "-" && hours > 12)) return undefined;
  // Etc/GMT signs are inverted: Etc/GMT-8 is UTC+8
  const zone = `Etc/GMT${m[1] === "+" ? "-" : "+"}${hours}`;
  return { label: `UTC${m[1]}${hours}`, zone, key: `UTC${m[1]}${hours}` };
}

/** One place from one key: a city name, alias, IANA name or UTC offset. */
export function findPlace(text: string): Place | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const city = INDEX.get(normalize(t));
  if (city) return cityPlace(city);
  const utc = utcPlace(t.replace(/\s+/g, ""));
  if (utc) return utc;
  if (t.includes("/")) {
    const zone = canonicalZone(t.replace(/\s+/g, "_"));
    if (zone) return { label: zone, zone, key: zone };
  }
  return undefined;
}

/** A place for a zone, named after a city in it if there is one. */
export function placeForZone(zone: string): Place {
  const city = CITIES.find((c) => sameZone(c.zone, zone));
  if (city) return cityPlace(city);
  return { label: zone, zone, key: zone };
}

/**
 * Reads places out of a sequence of words, longest names first, so "New York"
 * and "Ho Chi Minh City" are one place each. Returns what it couldn't read.
 */
export function readPlaces(words: string[]): { places: Place[]; unknown: string[] } {
  const places: Place[] = [];
  const unknown: string[] = [];
  let i = 0;
  while (i < words.length) {
    let matched = 0;
    for (let n = Math.min(MAX_WORDS, words.length - i); n >= 1; n--) {
      const place = findPlace(words.slice(i, i + n).join(" "));
      if (place) {
        places.push(place);
        matched = n;
        break;
      }
    }
    if (matched === 0) {
      unknown.push(words[i]);
      i++;
    } else i += matched;
  }
  return { places, unknown };
}

/** Names for an autocomplete list. */
export const PLACE_NAMES: string[] = CITIES.map((c) => c.name);
