/**
 * Words that mean someone may need help now, and what kind: in English,
 * Filipino and the mix people actually type. The terminal checks these before
 * anything else, a greeting or a joke included, so "hi, i want to die" is
 * never answered with small talk.
 *
 * Text arrives lower-cased, without apostrophes or other punctuation
 * (resolve.ts). Wrongly opening a page of hotlines costs a stranger one click;
 * missing someone who needs it is the mistake to avoid, so a doubtful phrase
 * belongs here. "Help" on its own doesn't: that's /help, which lists /sos.
 *
 * The ids are /sos's situations (src/skills/sos/situations.ts), kept as plain
 * words so the catalogue stays light. Tested in urgent.test.ts.
 */
import { distance } from "@/terminal/lib/seed";

/** What only sounds like one, on a site full of engineers and people filing leave: set aside before looking. */
const EVERYDAY =
  /\b(bleeding edge|(\d+|how many|few|many|in|or) kms|kms or|(na)?sunog( na sunog)?( na)?( (ang|yung|ung|iyong))? (ulam|kanin|sinaing|pagkain|niluto|niluluto|tinapay|adobo)|(aws|google|cloud|azure) kms|kms keys?|(cache|dns|data|model|prompt|arp) poisoning|mental health (days?|leaves?|breaks?)|emergency (leaves?|funds?|meetings?|fix(es)?|patch(es)?|deploy(s|ments?)?|releases?)|(prod|production|servers?|pipeline|build|db|database|cluster|staging|backlog|inbox) (is |are )?on fire|disaster recovery|fire (drills?|sale|emoji)|crisis management|trapped in (a |this |another )?(meeting|call|stand ?up))\b/g;

const SITUATIONS: [RegExp, string | null][] = [
  // someone thinking of dying or of hurting themselves, however it's put
  [
    /\b(suicid(e|al)|kill(ing)? my ?self|kms|disappear forever|(end|ending|take|taking) my (own )?life|end it all|(want|wants|wanna|wanting|ready|rather) (to )?(just )?(die|be dead)|wish i (was|were) (dead|never born)|better off (dead|without me)|(dont|do not) (want|wanna) (to )?(be alive|exist|(live|wake up|be here) (any ?more|again|like this)|(live|wake up)$)|(no|any) (reason|point) (to|in) (live|living)|tired of (living|life|being alive)|self ?harm(ing)?|(hurt|hurting|harm|harming|cut|cutting) my ?self|mental health|panic attacks?|crisis (line|hotline|support|number)|in (a )?crisis)\b/,
    "crisis",
  ],
  [
    /\b((mag|nag|pag)pa(pa)?kamatay|gusto (\w+ ){0,3}mamatay|mamatay na (lang )?ako|(pa)?patayin (\w+ ){0,3}sarili|(sa)?saktan (\w+ ){0,3}sarili|(ayoko|ayaw ko) (na |ng |nang ){0,2}mabuhay|sawa na (\w+ ){0,2}buhay|tapusin (\w+ ){0,3}buhay)\b/,
    "crisis",
  ],
  [
    /\b(ambulan(ce|s(i?)ya)|red cross|heart attack|cardiac arrest|(having|had) a (stroke|seizure)|not breathing|(cant|cannot) breathe|unconscious|bleeding|choking|poisoned|poisoning|overdos(e|ed|ing)|(too many|took (all|a lot of)( (my|the|his|her))?|swallowed) (\w+ )?(pills|tablets|meds|medicines?|bleach|poison)|(car|road|vehicular|motorcycle) accident|badly (hurt|injured)|(someone|somebody) is (hurt|injured|drowning)|need a (doctor|medic)|hospitals?|aksidente|nasagasaan|hindi (makahinga|humihinga)|inaatake|(na|hi|hini)himatay|dumudugo|naghihingalo|nalulunod|ospital)\b/,
    "medical",
  ],
  [/^fire$|\b(on fire|house fire|(theres|there is) (a )?fire|fire (department|dept|station|truck|hotline|number|emergency)|fire (in|at) (my|our|the|a) (\w+ )?(house|home|building|apartment|condo|unit|room|kitchen|street|block|village|barangay|school|office|garage|car|market|mall)|sunog|nasusunog|b[ou]mbero)\b/, "fire"],
  [
    /\b(domestic violence|vawc|(being|been|was|am|gets?|got) (abused|raped|molested|beaten up)|abusive (husband|wife|partner|boyfriend|girlfriend|father|mother|parents?|relationship)|raped?|sexual(ly)? (assault(ed)?|harass(ed|ment)?|abused?)|(husband|wife|partner|boyfriend|girlfriend|ex|father|mother|dad|mom|stepfather|stepdad|brother|uncle|asawa|tatay|nanay) (\w+ )?(hits?|hitting|beats?|beating|hurts?|hurting|chok(es|ed|ing)|punch(es|ed|ing)|kick(s|ed|ing)|threaten(s|ed|ing)) (me|us|her|him|them|my)|binubugbog|sinasaktan (ako|kami|niya)|ginahasa)\b/,
    "violence",
  ],
  [/\b(missing (child|kid|son|daughter)|lost child|child abuse|bantay bata|nawawala(ng)? (\w+ ){0,2}(bata|anak))\b/, "child"],
  [
    /\b(police|pulis|crimes?|robbed|robbery|burglars?|intruder|(breaking|broke) into|being followed|stalk(er|ing|ed)|kidnap(ped|ping)?|gunshots?|gunman|active shooter|missing person|(was|got|been) stolen|stole my|holdap|hinoldap|magnanakaw|n[ai]nakawan|unsafe|in danger)\b/,
    "danger",
  ],
  [/\b(flood(s|ed|ing)?|baha|typhoons?|bagyo|earthquakes?|lindol|landslides?|tsunami|evacuat(e|ion)|disaster|volcan(o|ic) eruption|lahar)\b/, "disaster"],
  [/\b(coast guard|stranded|(boat|ferry|ship) (is )?sinking)\b/, "transport"],
  [
    /\b(gas leak|smell gas|amoy gas|live wire|brown ?out|power (outage|interruption)|no (power|electricity|water)|walang (kuryente|tubig)|meralco|maynilad|manila water)\b/,
    "utility",
  ],
  // an emergency of some kind, without saying which
  [/\b(emergency|emergencies|hotlines?|911|rescue|saklolo|tulungan|trapped)\b/, null],
];

/** The words most worth understanding when they're typed in a hurry, one slip away. No other word is that close to any of them, "emergence" aside. */
const HURRIED = ["emergency", "ambulance", "suicide", "suicidal", "earthquake", "hospital"];

/** What kind of help `text` asks for: a situation's id, null for an emergency it doesn't name, undefined for none. */
export function urgent(text: string): string | null | undefined {
  const said = text
    .replace(/[a-z]{6,}/g, (word) => (word === "emergence" ? word : (HURRIED.find((meant) => Math.abs(meant.length - word.length) <= 1 && distance(word, meant) <= 1) ?? word)))
    .replace(EVERYDAY, " ");
  return SITUATIONS.find(([pattern]) => pattern.test(said))?.[1];
}

/** The same for text as someone wrote it, capitals, apostrophes and all. */
export function urgentIn(text: string): string | null | undefined {
  return urgent(text.toLowerCase().normalize("NFD").replace(/[’']|\p{M}/gu, "").replace(/[^a-z0-9]+/g, " ").trim());
}

/** Whether something written in a tool sounds like someone thinking of hurting themselves. Matched here, like at the prompt; never stored or sent. */
export const heavy = (text: string): boolean => urgentIn(text) === "crisis";
