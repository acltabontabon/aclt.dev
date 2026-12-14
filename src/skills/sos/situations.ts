/**
 * What people are going through, rather than which agency handles it: the
 * wayfinding on /sos. Each contact in the registry says which of these it is
 * for. `words` are what someone might type in search, in English, Filipino
 * and Taglish, with common misspellings and agency abbreviations.
 */

export type SituationId =
  | "medical"
  | "fire"
  | "danger"
  | "disaster"
  | "crisis"
  | "violence"
  | "child"
  | "local"
  | "transport"
  | "utility"
  | "overseas";

export interface Situation {
  id: SituationId;
  /** One word, for the filter row. */
  short: string;
  /** As a heading says it, once chosen. */
  label: string;
  /** Who answers, in a few plain words. */
  who: string;
  /** Someone's life or safety may be at stake: 911 leads. */
  urgent: boolean;
  /** Search vocabulary. */
  words: string[];
}

export const SITUATIONS: Situation[] = [
  {
    id: "medical",
    short: "Medical",
    label: "Medical emergency",
    who: "Ambulance, emergency medical help",
    urgent: true,
    words: ["ambulance", "ambulansya", "ambulansiya", "medical", "medic", "injured", "injury", "hurt", "bleeding", "unconscious", "collapsed", "not breathing", "heart attack", "stroke", "seizure", "hospital", "doctor", "red cross", "prc", "blood", "accident", "aksidente", "sakit", "nasugatan", "sugatan", "duguan", "nahimatay", "hinimatay", "ospital", "doktor", "dugo", "doh"],
  },
  {
    id: "fire",
    short: "Fire",
    label: "Fire and rescue",
    who: "Firefighters, rescue teams",
    urgent: true,
    words: ["fire", "smoke", "burning", "firefighter", "fire truck", "explosion", "trapped", "rescue", "bfp", "sunog", "nasusunog", "usok", "bumbero", "pagsabog", "naipit", "saklolo"],
  },
  {
    id: "danger",
    short: "Police",
    label: "Police and immediate danger",
    who: "Police, public safety",
    urgent: true,
    words: ["police", "pnp", "crime", "robbery", "theft", "stolen", "threat", "followed", "attack", "assault", "shooting", "gun", "knife", "unsafe", "danger", "missing", "missing person", "kidnap", "pulis", "pulisya", "magnanakaw", "nakaw", "ninakaw", "holdap", "hold up", "snatcher", "takot", "saklolo", "tulong", "nawawala", "nawala", "barilan", "saksak"],
  },
  {
    id: "disaster",
    short: "Disasters",
    label: "Natural disasters",
    who: "Disaster response, warnings",
    urgent: true,
    words: ["disaster", "flood", "flooding", "typhoon", "storm", "earthquake", "tsunami", "landslide", "volcano", "eruption", "evacuation", "evacuate", "evacuation center", "rescue", "pagasa", "phivolcs", "ndrrmc", "ocd", "drrmo", "baha", "binaha", "bagyo", "lindol", "lumindol", "pagguho", "guho", "bulkan", "lumikas", "kalamidad", "unos"],
  },
  {
    id: "crisis",
    short: "Crisis",
    label: "Mental health crisis",
    who: "Crisis lines, someone to talk to",
    urgent: false,
    words: ["crisis", "mental health", "suicide", "suicidal", "self harm", "self-harm", "depression", "depressed", "anxiety", "panic", "panic attack", "kill myself", "end my life", "hopeless", "counselling", "counseling", "talk to someone", "ncmh", "in touch", "hopeline", "lungkot", "malungkot", "pagod na", "ayoko na", "gusto ko nang mamatay", "kausap"],
  },
  {
    id: "violence",
    short: "Abuse",
    label: "Violence and abuse",
    who: "Help for women and anyone being hurt",
    urgent: true,
    words: ["violence", "abuse", "abused", "domestic violence", "vawc", "rape", "sexual assault", "harassment", "battered", "women", "woman", "wcpc", "aleng pulis", "trafficking", "inabuso", "binugbog", "bugbog", "sinasaktan", "karahasan", "panggagahasa", "asawa"],
  },
  {
    id: "child",
    short: "Children",
    label: "Child protection",
    who: "Helplines for children at risk",
    urgent: true,
    words: ["child", "children", "kid", "minor", "child abuse", "neglect", "missing child", "bantay bata", "dswd", "cwc", "bata", "anak", "batang", "inabandona", "pinabayaan"],
  },
  {
    id: "local",
    short: "City",
    label: "City and municipal help",
    who: "Your local government's rescue and disaster office",
    urgent: false,
    words: ["city", "municipal", "municipality", "barangay", "lgu", "city hall", "drrmo", "cdrrmo", "mdrrmo", "rescue", "local", "lungsod", "munisipyo", "tanod", "kapitan", "brgy"],
  },
  {
    id: "transport",
    short: "Travel",
    label: "Roads, sea and travel",
    who: "Expressways, coast guard, road help",
    urgent: false,
    words: ["stranded", "stuck", "road", "traffic", "breakdown", "flat tire", "car", "vehicle", "expressway", "tollway", "nlex", "slex", "mmda", "boat", "ferry", "ship", "sea", "port", "coast guard", "pcg", "drowning", "airport", "flight", "naia", "na-stranded", "nasiraan", "tirik", "barko", "bangka", "dagat", "nalulunod", "eroplano", "trapik"],
  },
  {
    id: "utility",
    short: "Utilities",
    label: "Power, water and gas hazards",
    who: "Live wires, outages, leaks",
    urgent: false,
    words: ["electricity", "power", "outage", "brownout", "blackout", "live wire", "fallen wire", "electric", "spark", "meralco", "water", "no water", "pipe", "burst pipe", "leak", "maynilad", "manila water", "gas", "gas leak", "lpg", "kuryente", "walang kuryente", "tubig", "walang tubig", "tagas", "tumatagas", "linya", "kawad", "amoy gas"],
  },
  {
    id: "overseas",
    short: "Abroad",
    label: "Filipinos overseas",
    who: "Help for OFWs and Filipinos abroad",
    urgent: false,
    words: ["abroad", "overseas", "ofw", "embassy", "consulate", "passport", "dfa", "owwa", "dmw", "poea", "repatriation", "migrant", "seafarer", "nasa ibang bansa", "ibang bansa", "embahada", "konsulado"],
  },
];

export const SITUATION_IDS = SITUATIONS.map((s) => s.id);

export function situationOf(id: string | undefined): Situation | undefined {
  return SITUATIONS.find((s) => s.id === id);
}
