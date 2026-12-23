/**
 * What people are going through, rather than which agency handles it: the
 * wayfinding on /sos. Each contact in the registry says which of these it is
 * for. `words` are what someone in it might type in search, in English,
 * Filipino and Taglish; `agencies` are names and initials that belong to it,
 * kept apart because someone who types "red cross" wants the Red Cross, not
 * everything medical (registry/search.ts).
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
  /** What it's called by someone it is happening to. Little words ("sa", "my") may be left out or in. */
  words: string[];
  /** Whose business it is, by name. */
  agencies: string[];
}

export const SITUATIONS: Situation[] = [
  {
    id: "medical",
    short: "Medical",
    label: "Medical emergency",
    who: "Ambulance, emergency medical help",
    urgent: true,
    words: ["ambulance", "ambulansya", "ambulansiya", "medical", "medical emergency", "medic", "injured", "injury", "hurt", "bleeding", "unconscious", "fainted", "collapsed", "not breathing", "can't breathe", "cant breathe", "trouble breathing", "difficulty breathing", "breathing", "choking", "heart attack", "cardiac arrest", "chest pain", "stroke", "seizure", "convulsion", "poison", "poisoned", "poisoning", "overdose", "burn", "burned", "burns", "broken bone", "fracture", "giving birth", "in labor", "pregnant", "snake bite", "dog bite", "bite", "rabies", "allergic reaction", "first aid", "emergency room", "er", "hospital", "doctor", "blood", "accident", "car accident", "car crash", "hit by a car", "electrocuted", "aksidente", "naaksidente", "disgrasya", "nadisgrasya", "nabangga", "banggaan", "nasagasaan", "sakit", "may sakit", "sugat", "nasugatan", "sugatan", "duguan", "dumudugo", "nahimatay", "hinimatay", "himatay", "walang malay", "hindi makahinga", "di makahinga", "hindi humihinga", "hirap huminga", "nahihirapan huminga", "atake", "atake sa puso", "inatake", "inaatake", "masakit ang dibdib", "dibdib", "kombulsyon", "nabulunan", "nalason", "lason", "napaso", "nabalian", "bali", "nahulog", "manganganak", "nanganganak", "buntis", "kagat ng aso", "kagat ng ahas", "kagat", "nakagat", "nakuryente", "naghihingalo", "ospital", "doktor", "dugo"],
    agencies: ["red cross", "prc", "doh", "ems"],
  },
  {
    id: "fire",
    short: "Fire",
    label: "Fire and rescue",
    who: "Firefighters, rescue teams",
    urgent: true,
    words: ["fire", "on fire", "smoke", "burning", "flames", "firefighter", "fire truck", "fire station", "fire department", "explosion", "trapped", "rescue", "gas leak", "amoy gas", "sunog", "nasusunog", "nasunog", "usok", "apoy", "nagliliyab", "bumbero", "pagsabog", "sumabog", "naipit"],
    agencies: ["bfp"],
  },
  {
    id: "danger",
    short: "Police",
    label: "Police and immediate danger",
    who: "Police, public safety",
    urgent: true,
    words: ["police", "police station", "crime", "robbery", "robbed", "robber", "theft", "thief", "stolen", "burglar", "burglary", "break in", "intruder", "threat", "threatened", "followed", "being followed", "stalker", "stalking", "attack", "attacked", "assault", "shooting", "shot", "gun", "knife", "stabbed", "unsafe", "danger", "in danger", "missing", "missing person", "kidnap", "kidnapped", "bomb", "bomb threat", "scam", "scammed", "fraud", "hacked", "pulis", "pulisya", "presinto", "magnanakaw", "nakaw", "ninakaw", "ninakawan", "nanakawan", "akyat bahay", "holdap", "holdaper", "hinoldap", "hold up", "snatcher", "takot", "natatakot", "sinusundan", "nawawala", "nawala", "barilan", "binaril", "putukan", "saksak", "sinaksak", "bomba", "nascam", "na scam", "estafa", "droga"],
    agencies: ["pnp"],
  },
  {
    id: "disaster",
    short: "Disasters",
    label: "Natural disasters",
    who: "Disaster response, warnings",
    urgent: true,
    words: ["disaster", "flood", "flooding", "flooded", "typhoon", "storm", "storm surge", "earthquake", "aftershock", "tsunami", "landslide", "volcano", "eruption", "ashfall", "evacuation", "evacuate", "evacuation center", "rescue", "baha", "binaha", "binabaha", "bumabaha", "bagyo", "lindol", "lumindol", "lumilindol", "yanig", "pagguho", "guho", "gumuho", "bulkan", "lahar", "lumikas", "kalamidad", "unos"],
    agencies: ["pagasa", "phivolcs", "ndrrmc", "ocd", "drrmo"],
  },
  {
    id: "crisis",
    short: "Crisis",
    label: "Mental health crisis",
    who: "Crisis lines, someone to talk to",
    urgent: false,
    words: ["crisis", "mental health", "suicide", "suicidal", "self harm", "self-harm", "depression", "depressed", "anxiety", "panic", "panic attack", "kill myself", "end my life", "want to die", "hurt myself", "hopeless", "lonely", "counselling", "counseling", "counselor", "therapist", "someone to talk to", "talk to someone", "lungkot", "malungkot", "pagod na", "ayoko na", "gusto ko nang mamatay", "mamatay", "magpakamatay", "magpapakamatay", "nagpapakamatay", "kausap", "makausap"],
    agencies: ["ncmh", "in touch", "hopeline"],
  },
  {
    id: "violence",
    short: "Abuse",
    label: "Violence and abuse",
    who: "Help for women and anyone being hurt",
    urgent: true,
    words: ["violence", "abuse", "abused", "domestic violence", "rape", "raped", "sexual assault", "sexual harassment", "harassment", "harassed", "molested", "battered", "beaten", "women", "woman", "trafficking", "inabuso", "binugbog", "binubugbog", "bugbog", "sinasaktan", "sinaktan", "karahasan", "panggagahasa", "ginahasa", "minolestiya", "asawa"],
    agencies: ["vawc", "wcpc", "aleng pulis"],
  },
  {
    id: "child",
    short: "Children",
    label: "Child protection",
    who: "Helplines for children at risk",
    urgent: true,
    words: ["child", "children", "kid", "kids", "minor", "child abuse", "neglect", "missing child", "lost child", "bullying", "bullied", "bata", "batang", "anak", "nawawalang bata", "inabandona", "pinabayaan"],
    agencies: ["bantay bata", "dswd", "cwc"],
  },
  {
    id: "local",
    short: "City",
    label: "City and municipal help",
    who: "Your local government's rescue and disaster office",
    urgent: false,
    words: ["city", "municipal", "municipality", "barangay", "barangay hall", "lgu", "city hall", "municipal hall", "rescue", "local", "lungsod", "munisipyo", "tanod", "kapitan", "barangay captain", "brgy"],
    agencies: ["drrmo", "cdrrmo", "mdrrmo"],
  },
  {
    id: "transport",
    short: "Travel",
    label: "Roads, sea and travel",
    who: "Expressways, coast guard, road help",
    urgent: false,
    words: ["stranded", "stuck", "road", "traffic", "breakdown", "flat tire", "car", "vehicle", "tow", "towing", "expressway", "tollway", "boat", "ferry", "ship", "sea", "port", "drowning", "capsized", "airport", "flight", "na-stranded", "nasiraan", "tirik", "tumirik", "barko", "bangka", "tumaob", "lumubog", "dagat", "nalulunod", "nalunod", "eroplano", "trapik"],
    agencies: ["nlex", "slex", "mmda", "coast guard", "pcg", "naia"],
  },
  {
    id: "utility",
    short: "Utilities",
    label: "Power, water and gas hazards",
    who: "Live wires, outages, leaks",
    urgent: false,
    words: ["electricity", "power", "outage", "power outage", "brownout", "blackout", "live wire", "fallen wire", "electric", "spark", "water", "no water", "no power", "pipe", "burst pipe", "leak", "gas", "gas leak", "lpg", "kuryente", "walang kuryente", "nawalan ng kuryente", "walang ilaw", "tubig", "walang tubig", "tagas", "tumatagas", "linya", "kawad", "poste", "amoy gas"],
    agencies: ["meralco", "maynilad", "manila water"],
  },
  {
    id: "overseas",
    short: "Abroad",
    label: "Filipinos overseas",
    who: "Help for OFWs and Filipinos abroad",
    urgent: false,
    words: ["abroad", "overseas", "ofw", "embassy", "consulate", "passport", "repatriation", "migrant", "seafarer", "nasa ibang bansa", "ibang bansa", "embahada", "konsulado"],
    agencies: ["dfa", "owwa", "dmw", "poea"],
  },
];

export const SITUATION_IDS = SITUATIONS.map((s) => s.id);

export function situationOf(id: string | undefined): Situation | undefined {
  return SITUATIONS.find((s) => s.id === id);
}
