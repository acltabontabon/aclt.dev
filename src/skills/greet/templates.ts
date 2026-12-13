import { rng } from "@/terminal/lib/seed";
import type { ArtId, Lang, Occasion, Relation, Tone } from "./payload";

/**
 * Greeting templates: small pools of lines per occasion and language,
 * combined by tone. Not every greeting needs an engineering joke, so jokes
 * only appear from "witty" up, and sensitive occasions never get the
 * unhinged ones. The personal message is the point; these lines frame it.
 *
 * {to} is the recipient's name; {what} is a custom occasion.
 */

interface Pools {
  sincere: string[];
  playful: string[];
  absurd: string[];
  openers: string[];
  wishes: string[];
  /** Gentle humour, no jargon. */
  light: string[];
  /** Engineering humour. */
  nerd: string[];
}

type Copy = Partial<Record<Lang, Pools>> & { en: Pools };

export interface OccasionInfo {
  id: Occasion;
  label: string;
  art: ArtId;
  /** Defaults to sincerity; unhinged humour is toned down. */
  sensitive?: boolean;
  /** How the transmission header names it. */
  transmission: string;
}

export const OCCASION_INFO: OccasionInfo[] = [
  { id: "birthday", label: "birthday", art: "cake", transmission: "Annual existence anniversary" },
  { id: "christmas", label: "christmas", art: "tree", transmission: "Seasonal joy deployment" },
  { id: "new-year", label: "new year", art: "fireworks", transmission: "Calendar migration" },
  { id: "congratulations", label: "congratulations", art: "trophy", transmission: "Achievement notification" },
  { id: "thank-you", label: "thank you", art: "flowers", transmission: "Gratitude acknowledgement" },
  { id: "anniversary", label: "anniversary", art: "hearts", transmission: "Another year of choosing each other" },
  { id: "farewell", label: "farewell", art: "sky", sensitive: true, transmission: "A departure, noted with care" },
  { id: "get-well", label: "get well", art: "flowers", sensitive: true, transmission: "Recovery wishes" },
  { id: "good-luck", label: "good luck", art: "sky", transmission: "Pre-deployment encouragement" },
  { id: "encouragement", label: "encouragement", art: "sky", sensitive: true, transmission: "A small morale patch" },
  { id: "friendship", label: "friendship", art: "gift", transmission: "Friendship heartbeat" },
  { id: "just-because", label: "just because", art: "gift", transmission: "Unsolicited human transmission" },
  { id: "custom", label: "custom", art: "gift", transmission: "{what}" },
];

export const TONE_INFO: { id: Tone; label: string; note: string; hidden?: boolean }[] = [
  { id: "wholesome", label: "Wholesome", note: "Warm, thoughtful, sincere." },
  { id: "witty", label: "Witty", note: "Playful, understated. No jargon required." },
  { id: "unhinged", label: "Unhinged", note: "Deadpan engineering humour. Questionable emotional intelligence." },
  { id: "spicy", label: "Extra Spicy", note: "Maximum personality. Still ends kindly." },
  { id: "sincere", label: "Emotionally Available", note: "Rare runtime configuration. Vulnerability detected.", hidden: true },
];

export const ART_LABEL: Record<ArtId, string> = {
  cake: "cake",
  tree: "tree & snow",
  fireworks: "fireworks",
  flowers: "flowers",
  hearts: "hearts",
  gift: "gift box",
  trophy: "trophy",
  sky: "quiet sky",
};

export const LANG_LABEL: Record<Lang, string> = { en: "English", fil: "Filipino", taglish: "Taglish" };

const COPY: Record<Occasion, Copy> = {
  birthday: {
    en: {
      sincere: ["HAPPY BIRTHDAY", "ANOTHER YEAR, WELL LIVED"],
      playful: ["ANOTHER LAP AROUND THE SUN", "LEVEL UP"],
      absurd: ["VERSION RELEASE SUCCESSFUL", "ANNUAL UPGRADE DEPLOYED"],
      openers: ["Happy birthday, {to}!", "{to}, happy birthday.", "It's your day, {to}."],
      wishes: [
        "Wishing you good health, real rest, and a year that's kind to you.",
        "I hope this year brings you more of what makes you happy.",
        "May the year ahead be full of good food, good people and good news.",
      ],
      light: ["Another year older, and somehow still the best company.", "You don't look a day over whatever you've decided to tell people."],
      nerd: [
        "Congratulations on completing another revolution around the sun without a major rollback.",
        "Another year older. Still no documentation. Backward compatibility remains questionable.",
        "New version released. Changelog: wiser, slightly more tired, fully supported.",
      ],
    },
    fil: {
      sincere: ["MALIGAYANG KAARAWAN", "ISANG TAON NA NAMAN"],
      playful: ["ISANG IKOT NA NAMAN SA ARAW", "LEVEL UP"],
      absurd: ["MATAGUMPAY ANG BAGONG BERSYON", "TAUNANG UPGRADE, NAKA-DEPLOY NA"],
      openers: ["Maligayang kaarawan, {to}!", "{to}, maligayang kaarawan."],
      wishes: [
        "Sana'y puno ng kalusugan, saya at pahinga ang bagong taon mo.",
        "Hiling ko na mas marami pang biyaya at mabubuting tao sa buhay mo.",
      ],
      light: ["Isang taon na namang mas matanda, pero ganoon pa rin kasarap kasama.", "Hindi halata ang edad mo. Seryoso. Medyo."],
      nerd: [
        "Isa na namang ikot sa araw nang walang major rollback. Congrats!",
        "Mas matanda na, wala pa ring dokumentasyon. Pero stable pa rin.",
      ],
    },
    taglish: {
      sincere: ["HAPPY BIRTHDAY", "ISANG TAON NA NAMAN"],
      playful: ["LEVEL UP", "ANOTHER LAP AROUND THE SUN"],
      absurd: ["VERSION RELEASE SUCCESSFUL", "NEW VERSION, SAME CHARM"],
      openers: ["Happy birthday, {to}!", "Hoy {to}, happy birthday!"],
      wishes: [
        "Sana healthy ka lagi, masaya, at may time ka magpahinga this year.",
        "Wishing you more blessings, more good food, and more chill days ngayong taon.",
      ],
      light: ["Mas matanda na, pero ikaw pa rin ang pinakamasayang kasama.", "Hindi halata ang age mo. Promise. Mostly."],
      nerd: [
        "Another year, another release. Walang major rollback, congrats!",
        "Mas matanda na, wala pa ring documentation. Pero stable pa rin naman.",
      ],
    },
  },
  christmas: {
    en: {
      sincere: ["MERRY CHRISTMAS", "PEACE AND GOOD THINGS"],
      playful: ["SEASON'S GREETINGS", "TIS THE SEASON"],
      absurd: ["SEASONAL JOY DEPLOYMENT", "HOLIDAY CHANGE FREEZE IN EFFECT"],
      openers: ["Merry Christmas, {to}!", "{to}, merry Christmas."],
      wishes: [
        "May your holidays be peaceful and your table full.",
        "I hope you get real rest this season, with the people who make you feel at home.",
        "Wishing you warmth, good food and a quiet moment or two.",
      ],
      light: ["May your noodles be delicious and your relatives' questions be few.", "Eat well. The diet can start in January. Or never."],
      nerd: [
        "May your holidays be peaceful, your noodles delicious, and your production alerts silent.",
        "Change freeze in effect. No deployments. Only food.",
      ],
    },
    fil: {
      sincere: ["MALIGAYANG PASKO", "PAYAPANG PASKO"],
      playful: ["PASKO NA!", "SIMOY NG PASKO"],
      absurd: ["NAKA-DEPLOY NA ANG SAYA NG PASKO", "CHANGE FREEZE: PASKO MUNA"],
      openers: ["Maligayang Pasko, {to}!", "{to}, Maligayang Pasko."],
      wishes: ["Sana'y payapa at masaya ang Pasko mo, kasama ang mga mahal mo.", "Hiling ko ang pahinga, masarap na noche buena, at tahimik na puso."],
      light: ["Sana kaunti lang ang magtatanong kung kailan ka mag-aasawa.", "Kumain nang marami. Sa Enero na ang diet. O hindi na."],
      nerd: ["Sana tahimik ang production alerts mo ngayong Pasko.", "Change freeze na. Walang deploy. Puro handa lang."],
    },
    taglish: {
      sincere: ["MERRY CHRISTMAS", "MALIGAYANG PASKO"],
      playful: ["PASKO NA!", "SEASON'S GREETINGS"],
      absurd: ["SEASONAL JOY DEPLOYMENT", "CHANGE FREEZE IN EFFECT"],
      openers: ["Merry Christmas, {to}!", "Maligayang Pasko, {to}!"],
      wishes: ["Sana peaceful at masaya ang Pasko mo kasama ang family mo.", "Wishing you pahinga, masarap na handa, and good vibes all season."],
      light: ["Sana konti lang ang titas na magtatanong ng 'kailan ka mag-aasawa?'", "Kain lang nang kain. Sa January na ang diet."],
      nerd: ["May your production alerts be silent ngayong Pasko.", "Change freeze na. Walang deploy, puro lechon lang."],
    },
  },
  "new-year": {
    en: {
      sincere: ["HAPPY NEW YEAR", "HERE'S TO THE YEAR AHEAD"],
      playful: ["NEW YEAR, SAME YOU (GOOD)", "FRESH START"],
      absurd: ["CALENDAR MIGRATION SUCCESSFUL", "YEAR ROLLOVER COMPLETE"],
      openers: ["Happy New Year, {to}!", "{to}, happy New Year."],
      wishes: [
        "Here's to more happiness, good health, and fewer unnecessary meetings.",
        "I hope this year brings you good surprises and gentle mornings.",
        "May the year ahead be lighter than the last.",
      ],
      light: ["New year. Same you. Which is good news.", "Resolutions are optional. Rest is not."],
      nerd: ["New year. Same technical debt. Better intentions.", "Year rollover complete. No data loss reported."],
    },
    fil: {
      sincere: ["MANIGONG BAGONG TAON", "PARA SA DARATING NA TAON"],
      playful: ["BAGONG TAON, BAGONG SIMULA", "PUTOK NA!"],
      absurd: ["MATAGUMPAY ANG PAGLIPAT NG KALENDARYO", "TAPOS NA ANG YEAR ROLLOVER"],
      openers: ["Manigong Bagong Taon, {to}!", "{to}, Manigong Bagong Taon."],
      wishes: ["Sana'y mas masaya, mas malusog, at mas magaan ang taon mo.", "Hiling ko ang magagandang balita at payapang mga umaga."],
      light: ["Bagong taon, ikaw pa rin. Magandang balita iyon.", "Hindi kailangan ng resolusyon. Pahinga, kailangan."],
      nerd: ["Bagong taon, parehong technical debt, mas mabuting intensyon.", "Year rollover, tapos na. Walang nawalang data."],
    },
    taglish: {
      sincere: ["HAPPY NEW YEAR", "MANIGONG BAGONG TAON"],
      playful: ["NEW YEAR, NEW START", "PUTOK NA!"],
      absurd: ["CALENDAR MIGRATION SUCCESSFUL", "YEAR ROLLOVER COMPLETE"],
      openers: ["Happy New Year, {to}!", "Manigong Bagong Taon, {to}!"],
      wishes: ["Sana mas masaya, mas healthy, at mas chill ang taon mo.", "Here's to good news, good food, at fewer unnecessary meetings."],
      light: ["New year, ikaw pa rin. Good news yun.", "Optional ang resolutions. Required ang pahinga."],
      nerd: ["New year, same technical debt, better intentions.", "Year rollover complete. Walang data loss."],
    },
  },
  congratulations: {
    en: {
      sincere: ["CONGRATULATIONS", "WELL DESERVED"],
      playful: ["LOOK AT YOU", "YOU DID THE THING"],
      absurd: ["ACHIEVEMENT UNLOCKED", "BUILD PASSED. ALL CHECKS GREEN."],
      openers: ["Congratulations, {to}!", "{to}, congratulations."],
      wishes: ["Seriously, well deserved.", "All that work paid off, and it shows.", "I'm genuinely happy for you. Enjoy this one."],
      light: ["I'd like to take some credit, but I did nothing. Congratulations anyway.", "Please remember us little people."],
      nerd: ["Your efforts have compiled successfully. No additional motivational meeting required.", "All checks green. Merged to main. Celebrate before the next ticket."],
    },
    fil: {
      sincere: ["BINABATI KITA", "KARAPAT-DAPAT"],
      playful: ["IKAW NA!", "NAGAWA MO!"],
      absurd: ["ACHIEVEMENT UNLOCKED", "PUMASA ANG BUILD"],
      openers: ["Binabati kita, {to}!", "{to}, congrats!"],
      wishes: ["Karapat-dapat ka diyan, seryoso.", "Nagbunga ang lahat ng pagod mo. Sulitin mo ito."],
      light: ["Gusto ko sanang umangkin ng credit, pero wala akong ginawa. Congrats pa rin!", "Huwag mo kaming kalimutan, ha."],
      nerd: ["Matagumpay na nag-compile ang pagsisikap mo.", "Green lahat ng checks. Merged na. Magdiwang muna bago ang susunod na ticket."],
    },
    taglish: {
      sincere: ["CONGRATULATIONS", "WELL DESERVED"],
      playful: ["IKAW NA!", "YOU DID IT"],
      absurd: ["ACHIEVEMENT UNLOCKED", "BUILD PASSED"],
      openers: ["Congrats, {to}!", "{to}, congratulations!"],
      wishes: ["Deserve mo yan, seryoso.", "Nagbunga lahat ng pagod mo. Enjoy mo ito."],
      light: ["Gusto ko sana mag-claim ng credit, pero wala akong ginawa. Congrats pa rin!", "Wag mo kaming kalimutan pag sikat ka na."],
      nerd: ["Your efforts have compiled successfully. Walang motivational meeting na kailangan.", "All checks green. Merged to main. Celebrate muna bago ang next ticket."],
    },
  },
  "thank-you": {
    en: {
      sincere: ["THANK YOU", "WITH GRATITUDE"],
      playful: ["THANKS A LOT (THE GOOD KIND)", "YOU'RE A GEM"],
      absurd: ["UNEXPECTED HUMAN KINDNESS DETECTED", "GRATITUDE.EXE HAS STARTED"],
      openers: ["Thank you, {to}.", "{to}, thank you."],
      wishes: ["Seriously, thank you. It means more than you probably realize.", "You didn't have to, and you did. I noticed.", "I'm grateful for you, and wanted you to know."],
      light: ["I owe you one. Possibly several. Let's not count.", "Consider this a formal thank-you, informally delivered."],
      nerd: ["Your contribution to human civilization has been acknowledged.", "This message is a pull request of gratitude. Please approve."],
    },
    fil: {
      sincere: ["SALAMAT", "TAOS-PUSONG PASASALAMAT"],
      playful: ["SALAMAT NANG MARAMI", "IKAW ANG BEST"],
      absurd: ["MAY NATUKLASANG KABAITAN", "NAGSIMULA NA ANG GRATITUDE.EXE"],
      openers: ["Salamat, {to}.", "{to}, maraming salamat."],
      wishes: ["Seryoso, salamat. Mas malaki ang ibig sabihin nito kaysa inaakala mo.", "Hindi mo kailangang gawin, pero ginawa mo. Napansin ko."],
      light: ["May utang ako sa'yo. Baka marami. Huwag na nating bilangin.", "Pormal na pasasalamat ito, hindi pormal na paraan."],
      nerd: ["Kinikilala ang iyong ambag sa sangkatauhan.", "Pull request ito ng pasasalamat. Paki-approve."],
    },
    taglish: {
      sincere: ["THANK YOU", "SALAMAT"],
      playful: ["THANKS A LOT", "YOU'RE THE BEST"],
      absurd: ["UNEXPECTED HUMAN KINDNESS DETECTED", "GRATITUDE.EXE STARTED"],
      openers: ["Thank you, {to}.", "Salamat talaga, {to}."],
      wishes: ["Seryoso, salamat. Mas malaki ang meaning nito than you think.", "Hindi mo naman kailangang gawin, pero ginawa mo. Na-appreciate ko yun."],
      light: ["May utang ako sa'yo. Baka marami. Wag na natin bilangin.", "Formal thank-you ito, informal lang ang delivery."],
      nerd: ["Your contribution to human civilization has been acknowledged.", "Pull request of gratitude ito. Paki-approve."],
    },
  },
  anniversary: {
    en: {
      sincere: ["HAPPY ANNIVERSARY", "ANOTHER YEAR TOGETHER"],
      playful: ["STILL CHOOSING YOU", "ANOTHER YEAR, STILL HERE"],
      absurd: ["UPTIME: ANOTHER FULL YEAR", "LONG-TERM SUPPORT RELEASE"],
      openers: ["Happy anniversary, {to}.", "{to}, happy anniversary."],
      wishes: ["Here's to more years of choosing each other.", "Thank you for every ordinary day that turned out to matter.", "I'd do it all again, every bit of it."],
      light: ["Another year of putting up with each other, and somehow liking it more.", "Still my favourite person to do nothing with."],
      nerd: ["Uptime: one more year. Incidents: minor. Satisfaction: high.", "Long-term support, renewed. No migration planned."],
    },
    fil: {
      sincere: ["MALIGAYANG ANIBERSARYO", "ISA PANG TAON NA MAGKASAMA"],
      playful: ["IKAW PA RIN", "ISANG TAON PA"],
      absurd: ["UPTIME: ISANG BUONG TAON", "LONG-TERM SUPPORT RELEASE"],
      openers: ["Maligayang anibersaryo, {to}.", "{to}, happy anniversary."],
      wishes: ["Sa marami pang taon na pinipili natin ang isa't isa.", "Salamat sa bawat karaniwang araw na naging mahalaga."],
      light: ["Isa pang taon ng pagtitiis sa isa't isa, at mas gusto ko pa.", "Ikaw pa rin ang paborito kong kasama sa walang ginagawa."],
      nerd: ["Uptime: isa pang taon. Maliit lang ang incidents.", "Na-renew ang long-term support. Walang migration."],
    },
    taglish: {
      sincere: ["HAPPY ANNIVERSARY", "ISA PANG TAON"],
      playful: ["IKAW PA RIN", "STILL CHOOSING YOU"],
      absurd: ["UPTIME: ONE MORE YEAR", "LONG-TERM SUPPORT RELEASE"],
      openers: ["Happy anniversary, {to}.", "{to}, happy anniversary!"],
      wishes: ["Sa marami pang years na pinipili natin ang isa't isa.", "Thank you sa bawat ordinary day na naging special."],
      light: ["Isa pang taon ng pagtitiis sa isa't isa, at mas gusto ko pa.", "Ikaw pa rin ang favorite kong kasama sa walang ginagawa."],
      nerd: ["Uptime: one more year. Minor incidents lang.", "Long-term support, renewed. Walang migration."],
    },
  },
  farewell: {
    en: {
      sincere: ["FAREWELL, FOR NOW", "UNTIL NEXT TIME"],
      playful: ["THIS ISN'T GOODBYE", "OFF YOU GO"],
      absurd: ["GRACEFUL SHUTDOWN INITIATED", "ACCESS REVOKED. FRIENDSHIP RETAINED."],
      openers: ["{to}, I'm going to miss you.", "Goodbye for now, {to}."],
      wishes: ["Wherever you're headed, I hope it's good to you.", "Thank you for the time we shared. It counted.", "Go well. Keep in touch."],
      light: ["The place won't be the same. Mostly quieter.", "Who will I complain to now?"],
      nerd: ["Access revoked. Friendship retained.", "Your knowledge transfer is complete. The vibes cannot be transferred."],
    },
    fil: {
      sincere: ["PAALAM MUNA", "HANGGANG SA MULI"],
      playful: ["HINDI ITO PAALAM", "SIGE, LAKAD NA"],
      absurd: ["GRACEFUL SHUTDOWN, SINIMULAN NA", "TINANGGAL ANG ACCESS. NANATILI ANG PAGKAKAIBIGAN."],
      openers: ["{to}, mami-miss kita.", "Paalam muna, {to}."],
      wishes: ["Saan ka man papunta, sana mabuti ito sa'yo.", "Salamat sa mga panahong pinagsamahan natin."],
      light: ["Hindi na magiging pareho rito. Mas tahimik, siguro.", "Kanino na ako magrereklamo ngayon?"],
      nerd: ["Tinanggal ang access. Nanatili ang pagkakaibigan.", "Tapos ang knowledge transfer. Ang good vibes, hindi mata-transfer."],
    },
    taglish: {
      sincere: ["FAREWELL, FOR NOW", "HANGGANG SA MULI"],
      playful: ["HINDI ITO GOODBYE", "SIGE, GO NA"],
      absurd: ["GRACEFUL SHUTDOWN INITIATED", "ACCESS REVOKED. FRIENDSHIP RETAINED."],
      openers: ["{to}, mami-miss kita.", "Goodbye for now, {to}."],
      wishes: ["Saan ka man pumunta, sana good things lang.", "Thank you sa lahat ng pinagsamahan natin. Keep in touch!"],
      light: ["Hindi na magiging pareho dito. Mas tahimik siguro.", "Kanino na ako magrereklamo ngayon?"],
      nerd: ["Access revoked. Friendship retained.", "Knowledge transfer complete. Pero yung vibes, hindi ma-transfer."],
    },
  },
  "get-well": {
    en: {
      sincere: ["GET WELL SOON", "THINKING OF YOU"],
      playful: ["REST UP", "DOCTOR'S ORDERS"],
      absurd: ["RECOVERY IN PROGRESS", "HUMAN MAINTENANCE WINDOW"],
      openers: ["{to}, get well soon.", "Thinking of you, {to}."],
      wishes: ["Rest, take your time, and let people look after you.", "I hope each day feels a little better than the last.", "Nothing needs you more right now than your own rest."],
      light: ["You're excused from everything. Officially.", "Please drink the water. All of it."],
      nerd: ["Scheduled maintenance in progress. Take all the time you need.", "Everything else can wait in the queue."],
    },
    fil: {
      sincere: ["MAGPAGALING KA", "IKAW ANG NASA ISIP KO"],
      playful: ["PAHINGA MUNA", "UTOS NG DOKTOR"],
      absurd: ["NAGPAPAGALING", "MAINTENANCE WINDOW NG TAO"],
      openers: ["{to}, magpagaling ka agad.", "Iniisip kita, {to}."],
      wishes: ["Magpahinga ka, dahan-dahan lang, at hayaan mong alagaan ka nila.", "Sana bawat araw ay mas gumagaan ang pakiramdam mo."],
      light: ["Exempted ka sa lahat. Opisyal.", "Uminom ka ng tubig. Lahat."],
      nerd: ["Nasa maintenance ka muna. Walang nagmamadali.", "Pwedeng maghintay ang lahat ng iba sa pila."],
    },
    taglish: {
      sincere: ["GET WELL SOON", "THINKING OF YOU"],
      playful: ["PAHINGA MUNA", "DOCTOR'S ORDERS"],
      absurd: ["RECOVERY IN PROGRESS", "HUMAN MAINTENANCE WINDOW"],
      openers: ["{to}, get well soon.", "Iniisip kita, {to}."],
      wishes: ["Pahinga ka muna, dahan-dahan lang, at magpa-alaga ka.", "Sana everyday mas gumagaan pakiramdam mo."],
      light: ["Excused ka sa lahat. Official yan.", "Inom ka ng tubig. Lahat."],
      nerd: ["Scheduled maintenance in progress. Walang nagmamadali.", "Lahat ng iba, pwedeng maghintay sa queue."],
    },
  },
  "good-luck": {
    en: {
      sincere: ["GOOD LUCK", "YOU'VE GOT THIS"],
      playful: ["GO GET IT", "BREAK A LEG"],
      absurd: ["PRE-DEPLOYMENT CHECKLIST: YOU", "RELEASE CANDIDATE APPROVED"],
      openers: ["Good luck, {to}!", "{to}, you've got this."],
      wishes: ["You're more ready than you feel.", "Whatever happens, I'm proud of you for going for it.", "Go show them what you can do."],
      light: ["Luck is just preparation wearing a nicer shirt.", "I'll be nervous for you so you don't have to."],
      nerd: ["All pre-deployment checks passed. Ship it.", "You are the release candidate everyone was waiting for."],
    },
    fil: {
      sincere: ["GOOD LUCK", "KAYA MO 'YAN"],
      playful: ["LABAN!", "GO LANG NANG GO"],
      absurd: ["PRE-DEPLOYMENT CHECKLIST: IKAW", "APRUBADO ANG RELEASE CANDIDATE"],
      openers: ["Good luck, {to}!", "{to}, kaya mo 'yan."],
      wishes: ["Mas handa ka kaysa sa nararamdaman mo.", "Anuman ang mangyari, proud ako na sinubukan mo."],
      light: ["Ako na ang kakabahan para sa'yo.", "Ang swerte, paghahanda lang na naka-pormal."],
      nerd: ["Pasado lahat ng pre-deployment checks. I-ship na.", "Ikaw ang release candidate na hinihintay ng lahat."],
    },
    taglish: {
      sincere: ["GOOD LUCK", "KAYA MO YAN"],
      playful: ["LABAN!", "GO GET IT"],
      absurd: ["PRE-DEPLOYMENT CHECKLIST: YOU", "RELEASE CANDIDATE APPROVED"],
      openers: ["Good luck, {to}!", "{to}, kaya mo yan!"],
      wishes: ["Mas ready ka than you feel.", "Whatever happens, proud ako na tinry mo."],
      light: ["Ako na kakabahan para sa'yo.", "Luck is just preparation na naka-polo."],
      nerd: ["All pre-deployment checks passed. Ship it!", "Ikaw ang release candidate na hinihintay ng lahat."],
    },
  },
  encouragement: {
    en: {
      sincere: ["YOU'RE DOING BETTER THAN YOU THINK", "ONE STEP AT A TIME"],
      playful: ["HANG IN THERE", "STILL STANDING"],
      absurd: ["MORALE PATCH APPLIED", "YOU ARE NOT A FAILED BUILD"],
      openers: ["{to}, just a note.", "Hey {to}."],
      wishes: ["It's okay to go slowly. You're still going.", "Hard seasons end. You don't have to carry this one alone.", "I believe in you, on the days you don't."],
      light: ["Rest is not quitting. Snacks are not optional.", "You're allowed to take today one coffee at a time."],
      nerd: ["You are not a failed build. You are a work in progress.", "Retrying with exponential patience."],
    },
    fil: {
      sincere: ["MAS MAGALING KA KAYSA INAAKALA MO", "ISANG HAKBANG LANG"],
      playful: ["KAPIT LANG", "NARIRITO KA PA RIN"],
      absurd: ["NA-APPLY NA ANG MORALE PATCH", "HINDI KA FAILED BUILD"],
      openers: ["{to}, maikling paalala lang.", "Uy, {to}."],
      wishes: ["Ayos lang ang mabagal. Tuloy ka pa rin.", "Natatapos ang mabibigat na panahon. Hindi mo kailangang buhatin ito nang mag-isa."],
      light: ["Ang pahinga ay hindi pagsuko. Kailangan ang meryenda.", "Pwedeng isang kape lang muna ang harapin mo ngayon."],
      nerd: ["Hindi ka failed build. Work in progress ka.", "Nagre-retry nang may mahabang pasensya."],
    },
    taglish: {
      sincere: ["YOU'RE DOING BETTER THAN YOU THINK", "ISANG STEP LANG"],
      playful: ["KAPIT LANG", "HANG IN THERE"],
      absurd: ["MORALE PATCH APPLIED", "HINDI KA FAILED BUILD"],
      openers: ["{to}, quick reminder lang.", "Uy, {to}."],
      wishes: ["Okay lang mabagal. Tuloy ka pa rin.", "Matatapos din ang heavy season na ito. Hindi mo kailangang buhatin mag-isa."],
      light: ["Rest is not quitting. Required ang snacks.", "Pwede mong harapin ang araw na ito one coffee at a time."],
      nerd: ["Hindi ka failed build. Work in progress ka.", "Retrying with exponential patience."],
    },
  },
  friendship: {
    en: {
      sincere: ["GLAD YOU'RE MY FRIEND", "FRIENDS, STILL"],
      playful: ["FRIENDSHIP CHECK-IN", "YOU'RE STUCK WITH ME"],
      absurd: ["FRIENDSHIP HEARTBEAT: OK", "CONNECTION KEEPALIVE"],
      openers: ["{to}, hi.", "Just checking in, {to}."],
      wishes: ["I don't say it enough: I'm really glad we're friends.", "Thanks for being someone I can be myself around."],
      light: ["This is your periodic reminder that you're stuck with me.", "No reason. Just friendship maintenance."],
      nerd: ["Sending a keepalive so this connection never times out.", "Friendship heartbeat received. Status: healthy."],
    },
    fil: {
      sincere: ["MASAYA AKONG KAIBIGAN KITA", "MAGKAIBIGAN PA RIN"],
      playful: ["KUMUSTA NA?", "HINDI KA NA MAKAKATAKAS"],
      absurd: ["FRIENDSHIP HEARTBEAT: OK", "KEEPALIVE NG PAGKAKAIBIGAN"],
      openers: ["{to}, kumusta?", "Nangungumusta lang, {to}."],
      wishes: ["Hindi ko ito madalas sabihin: masaya ako na magkaibigan tayo.", "Salamat at kasama kita kahit ano pa ako."],
      light: ["Paalala lang: hindi ka na makakatakas sa akin.", "Walang dahilan. Maintenance lang ng pagkakaibigan."],
      nerd: ["Nagpapadala ng keepalive para hindi mag-timeout ang koneksyon natin.", "Healthy ang friendship heartbeat."],
    },
    taglish: {
      sincere: ["GLAD YOU'RE MY FRIEND", "FRIENDS PA RIN"],
      playful: ["FRIENDSHIP CHECK-IN", "STUCK KA NA SA AKIN"],
      absurd: ["FRIENDSHIP HEARTBEAT: OK", "CONNECTION KEEPALIVE"],
      openers: ["{to}, kumusta?", "Checking in lang, {to}."],
      wishes: ["Di ko masyadong nasasabi: sobrang glad ako na friends tayo.", "Thank you kasi I can be myself pag kasama kita."],
      light: ["Reminder lang na stuck ka na sa akin.", "Walang reason. Friendship maintenance lang."],
      nerd: ["Sending a keepalive para hindi mag-timeout ang friendship natin.", "Friendship heartbeat received. Status: healthy."],
    },
  },
  "just-because": {
    en: {
      sincere: ["JUST BECAUSE", "A SMALL NOTE"],
      playful: ["NO REASON", "FOR NO PARTICULAR REASON"],
      absurd: ["UNSOLICITED HUMAN TRANSMISSION", "NO TICKET. NO JUSTIFICATION."],
      openers: ["Hi {to}.", "{to}, this is for you."],
      wishes: ["Just wanted to remind you that you're pretty awesome.", "I thought of you today, and it made me smile.", "You make things better just by being around."],
      light: ["No occasion. No agenda. Possibly a snack later.", "This message has no purpose except you."],
      nerd: ["No particular occasion. No Jira ticket. No business justification.", "This message was not requested, reviewed or estimated."],
    },
    fil: {
      sincere: ["WALA LANG", "MAIKLING MENSAHE"],
      playful: ["WALANG DAHILAN", "TRIP LANG"],
      absurd: ["HINDI HININGING MENSAHE", "WALANG TICKET. WALANG DAHILAN."],
      openers: ["Hi {to}.", "{to}, para sa'yo ito."],
      wishes: ["Gusto ko lang ipaalala na ang galing mo.", "Naisip kita ngayon, at napangiti ako."],
      light: ["Walang okasyon. Walang agenda. Baka may meryenda mamaya.", "Walang silbi ang mensaheng ito maliban sa'yo."],
      nerd: ["Walang okasyon. Walang Jira ticket. Walang business justification.", "Hindi ito hiniling, nirebyu, o inestima."],
    },
    taglish: {
      sincere: ["JUST BECAUSE", "WALA LANG"],
      playful: ["NO REASON", "TRIP LANG"],
      absurd: ["UNSOLICITED HUMAN TRANSMISSION", "NO TICKET. NO JUSTIFICATION."],
      openers: ["Hi {to}.", "{to}, para sa'yo ito."],
      wishes: ["Gusto ko lang i-remind ka na ang galing mo.", "Naisip kita today, and napangiti ako."],
      light: ["Walang occasion. Walang agenda. Baka may merienda later.", "This message has no purpose except you."],
      nerd: ["No particular occasion. No Jira ticket. No business justification.", "Hindi ito requested, reviewed, or estimated."],
    },
  },
  custom: {
    en: {
      sincere: ["{WHAT}", "A NOTE FOR {WHAT}"],
      playful: ["{WHAT}!", "ABOUT THAT {WHAT}"],
      absurd: ["EVENT DETECTED: {WHAT}", "{WHAT}: ACKNOWLEDGED"],
      openers: ["{to}, this one's about {what}.", "Hi {to}."],
      wishes: ["I wanted to mark this with you.", "I'm thinking of you, and I'm glad I get to say so.", "This felt worth more than a text."],
      light: ["I made you a whole link. That's how serious this is.", "Consider this officially noted."],
      nerd: ["Event received, processed and celebrated.", "This occasion has been logged at the highest severity: important."],
    },
    fil: {
      sincere: ["{WHAT}", "PARA SA {WHAT}"],
      playful: ["{WHAT}!", "TUNGKOL SA {WHAT}"],
      absurd: ["NATUKLASANG KAGANAPAN: {WHAT}", "{WHAT}: KINILALA"],
      openers: ["{to}, tungkol ito sa {what}.", "Hi {to}."],
      wishes: ["Gusto kong markahan ito kasama ka.", "Iniisip kita, at masaya akong masabi ito."],
      light: ["Gumawa pa ako ng link para dito. Ganyan kaseryoso.", "Opisyal nang naitala."],
      nerd: ["Natanggap, naproseso, at ipinagdiwang ang kaganapan.", "Naka-log ito sa pinakamataas na severity: mahalaga."],
    },
    taglish: {
      sincere: ["{WHAT}", "PARA SA {WHAT}"],
      playful: ["{WHAT}!", "ABOUT THAT {WHAT}"],
      absurd: ["EVENT DETECTED: {WHAT}", "{WHAT}: ACKNOWLEDGED"],
      openers: ["{to}, about {what} ito.", "Hi {to}."],
      wishes: ["Gusto ko lang i-mark ito with you.", "Iniisip kita, and glad ako na masabi ito."],
      light: ["Gumawa pa ako ng link para dito. Ganyan ka-serious.", "Officially noted."],
      nerd: ["Event received, processed, and celebrated.", "Logged ito at the highest severity: important."],
    },
  },
};

const SHARED: Record<Lang, { turn: string[]; sincere: string[]; relation: Record<Relation, string[]>; closers: Record<"warm" | "playful" | "absurd", string[]>; ps: string[] }> = {
  en: {
    turn: ["Seriously though,", "But really,", "All jokes aside,"],
    sincere: [
      "I don't say these things often enough, so I'm saying them here, plainly.",
      "You matter to me more than I usually manage to show.",
      "Whatever today looks like for you, I'm in your corner.",
    ],
    relation: {
      friend: ["I'm lucky to have a friend like you.", "Thanks for always being around."],
      colleague: ["Working with you makes the hard days lighter.", "You make the team better, and everyone knows it."],
      family: ["I'm proud to be your family.", "Home is wherever you are."],
      partner: ["I'm lucky it's you.", "Every day with you is my favourite kind of ordinary."],
      someone: ["I hope you know how much you're appreciated.", "The world is better with you in it."],
    },
    closers: {
      warm: ["Take care.", "Enjoy your day.", "With love."],
      playful: ["Enjoy it. That's an order.", "Go celebrate. Responsibly-ish."],
      absurd: ["Human connection established.", "End of transmission. Feelings delivered."],
    },
    ps: ["P.S. This greeting was generated by a noodle-powered runtime. The feelings were not.", "P.S. No microservices were harmed in the making of this message."],
  },
  fil: {
    turn: ["Pero seryoso,", "Pero totoo,", "Biro lang ang mga iyon,"],
    sincere: ["Hindi ko ito madalas masabi, kaya sasabihin ko na rito nang diretso.", "Mahalaga ka sa akin, higit pa sa naipapakita ko.", "Anuman ang araw mo ngayon, nandito ako para sa'yo."],
    relation: {
      friend: ["Masuwerte ako na kaibigan kita.", "Salamat sa palaging pagdamay."],
      colleague: ["Gumagaan ang mabibigat na araw kapag kasama ka sa trabaho.", "Mas gumaganda ang team dahil sa'yo."],
      family: ["Ipinagmamalaki kong pamilya kita.", "Kung nasaan ka, doon ang tahanan."],
      partner: ["Masuwerte ako na ikaw.", "Bawat araw na kasama ka ang paborito kong karaniwang araw."],
      someone: ["Sana alam mong pinahahalagahan ka.", "Mas maganda ang mundo dahil nandito ka."],
    },
    closers: {
      warm: ["Ingat palagi.", "Mag-enjoy ka ngayong araw.", "Nagmamahal,"],
      playful: ["Mag-enjoy ka. Utos 'yan.", "Magdiwang ka. Medyo responsable."],
      absurd: ["Naitatag ang koneksyon ng tao.", "Tapos ang transmisyon. Naihatid ang damdamin."],
    },
    ps: ["P.S. Gawa ng runtime na pinapatakbo ng noodles ang pagbating ito. Hindi ang damdamin.", "P.S. Walang microservice na nasaktan sa paggawa nito."],
  },
  taglish: {
    turn: ["Pero seriously,", "Pero totoo,", "All jokes aside,"],
    sincere: ["Hindi ko ito madalas masabi, so sasabihin ko na dito nang diretso.", "Importante ka sa akin, more than I usually show.", "Kahit anong mangyari today, nandito lang ako para sa'yo."],
    relation: {
      friend: ["Swerte ko na friend kita.", "Thank you kasi lagi kang nandiyan."],
      colleague: ["Mas gumagaan ang heavy days kapag ikaw ang ka-team.", "Mas gumaganda ang team dahil sa'yo."],
      family: ["Proud ako na family kita.", "Kung nasaan ka, doon ang home."],
      partner: ["Swerte ko na ikaw.", "Every day with you is my favorite kind of ordinary."],
      someone: ["Sana alam mo na appreciated ka.", "Mas maganda ang mundo kasi nandito ka."],
    },
    closers: {
      warm: ["Ingat lagi!", "Enjoy your day!", "With love,"],
      playful: ["Enjoy mo yan. Utos yan.", "Celebrate ka. Responsibly-ish."],
      absurd: ["Human connection established.", "End of transmission. Feelings delivered."],
    },
    ps: ["P.S. Noodle-powered runtime ang gumawa ng greeting na ito. Pero ang feelings, hindi.", "P.S. Walang microservice na nasaktan sa paggawa nito."],
  },
};

export interface ComposeInput {
  occasion: Occasion;
  custom: string;
  to: string;
  lang: Lang;
  tone: Tone;
  relation: Relation;
  seed: number;
}

export interface Composed {
  headline: string;
  body: string;
  /** Set when the tone was softened for a sensitive occasion. */
  softened: boolean;
}

export function occasionInfo(id: Occasion): OccasionInfo {
  return OCCASION_INFO.find((o) => o.id === id) ?? OCCASION_INFO[OCCASION_INFO.length - 1];
}

/** The tone actually used: sensitive occasions never get the unhinged lines. */
export function effectiveTone(occasion: Occasion, tone: Tone): Tone {
  return occasionInfo(occasion).sensitive && (tone === "unhinged" || tone === "spicy") ? "witty" : tone;
}

export function compose(input: ComposeInput): Composed {
  const random = rng(input.seed || 1);
  const choose = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length) % list.length];
  const pools = COPY[input.occasion][input.lang] ?? COPY[input.occasion].en;
  const shared = SHARED[input.lang];
  const tone = effectiveTone(input.occasion, input.tone);
  const name = input.to.trim() || "you";
  const what = input.custom.trim() || "this";
  const fill = (text: string) => text.replace(/\{to\}/g, name).replace(/\{what\}/g, what).replace(/\{WHAT\}/g, what.toUpperCase());
  const two = (list: readonly string[]) => {
    const first = choose(list);
    const rest = list.filter((x) => x !== first);
    return rest.length > 0 ? [first, choose(rest)] : [first];
  };

  const headline = fill(choose(tone === "witty" ? pools.playful : tone === "unhinged" || tone === "spicy" ? pools.absurd : pools.sincere));
  const opener = fill(choose(pools.openers));
  const relation = choose(shared.relation[input.relation]);
  let lines: string[];
  switch (tone) {
    case "wholesome":
      lines = [opener, "", ...two(pools.wishes), relation, "", choose(shared.closers.warm)];
      break;
    case "witty":
      lines = [opener, "", choose(pools.light), "", `${choose(shared.turn)} ${lowerFirst(choose(pools.wishes))}`, "", choose(shared.closers.playful)];
      break;
    case "unhinged":
      lines = [opener, "", ...two(pools.nerd), "", `${choose(shared.turn)} ${lowerFirst(choose(pools.wishes))}`, "", choose(shared.closers.absurd)];
      break;
    case "spicy":
      lines = [opener, "", ...two(pools.nerd), choose(pools.light), "", `${choose(shared.turn)} ${lowerFirst(choose(pools.wishes))}`, relation, "", choose(shared.closers.absurd), "", choose(shared.ps)];
      break;
    case "sincere":
      lines = [opener, "", choose(shared.sincere), "", ...two(pools.wishes), relation, "", choose(shared.closers.warm)];
      break;
  }
  return { headline, body: lines.map(fill).join("\n").replace(/\n{3,}/g, "\n\n").trim(), softened: tone !== input.tone };
}

export function lowerFirst(text: string): string {
  // keep "I" and names capitalised
  return /^(I\b|I'|[A-Z][a-z]+[A-Z])/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

/** How the recipient's header names the occasion. */
export function transmissionLabel(occasion: Occasion, custom: string, tone: Tone): string {
  const info = occasionInfo(occasion);
  if (occasion === "custom") return custom || "Something worth marking";
  if (tone === "sincere" || tone === "wholesome") return info.label.replace(/^\w/, (c) => c.toUpperCase());
  return info.transmission;
}

/**
 * Every sentence the templates can produce, placeholders and all, in a stable
 * order. phrases.ts freezes this list so a link can say "sentence 12" instead
 * of spelling it out (payload.ts, version 2); this function is only used to
 * check that the frozen list still covers the templates.
 */
export function templatePhrases(): string[] {
  const out: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(COPY);
  walk(SHARED);
  return [...new Set(out)];
}
