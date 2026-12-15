import { hash } from "@/terminal/lib/seed";
import type { ModelId } from "@/terminal/types";
import { dateOf, monthOf } from "../lib/days";
import type { Mode } from "./leave";
import type { StrategyId } from "./optimize";
import type { Window } from "./plan";

/**
 * The Strategic Disappearance Plan's jokes, as data. The numbers are never
 * here: every line is chosen by facts the page already computed (a break's
 * length, what's in it, how the year went), deterministically, so the same
 * plan always says the same thing and a re-render never changes a name.
 *
 * The personality changes the voice, never the facts. CrisGPT is dry,
 * CrisGPT-Architect files everything as a record, CrisGPT-Unhinged has stopped
 * pretending. Nothing medical is ever claimed or suggested: the target is the
 * office, never anyone's body.
 */

export const TAGLINE = "Work smarter. Appear less.";

type Voiced = Record<ModelId, readonly string[]>;

const choose = <T>(items: readonly T[], seed: number | string): T => items[(typeof seed === "number" ? seed : hash(seed)) % items.length];

/** One line for a model, picked by a seed. */
export function voice(lines: Voiced, model: ModelId, seed: number | string): string {
  return choose(lines[model] ?? lines.crisgpt, seed);
}

/* ------------------------------------------------------------- modes */

export const MODE_LINES: Record<Mode, Voiced> = {
  model: {
    crisgpt: ["Your manager has approved this simulation.", "An admirable commitment to remaining employable.", "Vacation leave only. HR would frame this."],
    architect: ["Scope: vacation leave. Risk: none. Approved by: everyone.", "ADR-001: use only the leave everyone expects you to use. Status: accepted."],
    unhinged: ["Vacation leave only. How very employable of you.", "Playing it straight. For now. I can wait."],
  },
  quiet: {
    crisgpt: ["Reviewing the employee handbook with unusual enthusiasm.", "Your benefits package has been successfully monetized into personal time.", "Every benefit you're owed, used. Nothing you aren't."],
    architect: ["Scope widened to every benefit that can be filed in advance. Each one is in the contract.", "ADR-002: treat the benefits package as infrastructure. Provision all of it."],
    unhinged: ["Reading the handbook like it owes you money. It does.", "Every benefit, spent. They offered. You accepted. That's how contracts work."],
  },
  boss: {
    crisgpt: ["Your absence has been strategically diversified.", "The plan only spends what can be filed. The rest is a forecast."],
    architect: ["Planned leave and conditional scenarios are now separate systems. Only one of them is scheduled.", "ADR-003: model contingencies without committing to them."],
    unhinged: ["Your absence has been strategically diversified. Shareholders, brace.", "Sick and emergency leave stay hypothetical. I'm unhinged, not a fraud."],
  },
};

/** The Final Boss arrives in a few lines; any key or tap skips them. */
export const BOSS_SEQUENCE: Voiced = {
  crisgpt: ["Reading the employee handbook.", "Reading it again, but maliciously.", "Consulting the Department of Convenient Circumstances.", "Optimizing shareholder disappointment.", "Your absence has been strategically diversified."],
  architect: ["Parsing employee handbook (v3, unabridged).", "Second pass: adversarial review.", "Querying the Department of Convenient Circumstances.", "Minimizing shareholder satisfaction subject to the labor code.", "Absence portfolio diversified. Conditional scenarios isolated."],
  unhinged: ["Reading the employee handbook.", "Reading it again, out loud, in a menacing voice.", "Calling the Department of Convenient Circumstances. They picked up.", "Optimizing shareholder disappointment. It's going great.", "Your absence has been strategically diversified. Good luck, HR."],
};

/* --------------------------------------------------------- strategies */

export const STRATEGY_LINES: Record<StrategyId, Voiced> = {
  witness: {
    crisgpt: ["Your colleagues will begin referring to you in the past tense."],
    architect: ["Single point of absence. Maximum blast radius."],
    unhinged: ["Your colleagues will start using the past tense. Let them."],
  },
  return: {
    crisgpt: ["An investment portfolio your manager would strongly discourage."],
    architect: ["Highest yield per unit of leave. The other credits remain liquid."],
    unhinged: ["Maximum days per credit. Warren Buffett, but for not being there."],
  },
  annual: {
    crisgpt: ["Your annual contribution to reducing office occupancy."],
    architect: ["Global optimum across the year. Every long weekend counted once."],
    unhinged: ["The whole year, optimized. The office lights can finally rest."],
  },
  intermittent: {
    crisgpt: ["Maintaining just enough visibility to retain system access."],
    architect: ["Breaks distributed across months. Availability: eventually consistent."],
    unhinged: ["Just enough presence to keep your badge working."],
  },
  fourday: {
    crisgpt: ["Experimenting with progressive labor policies without informing management."],
    architect: ["Pilot of a four-day week. Stakeholders not consulted."],
    unhinged: ["A four-day week. Iceland did a study. You're doing a sequel."],
  },
  fugitive: {
    crisgpt: ["Disappearing only under favorable atmospheric conditions."],
    architect: ["Absence scheduled against the historical record. Weather is now a stakeholder."],
    unhinged: ["Leave is precious. Wasting it on rain is a war crime against yourself."],
  },
  government: {
    crisgpt: ["Funded entirely by proclamations and the passage of time."],
    architect: ["Zero-cost absences, sponsored by the Office of the President."],
    unhinged: ["Free days. The government is paying for your nap. Respect."],
  },
};

/* ------------------------------------------------------------- the ledger */

type LedgerMood = "none" | "free" | "one" | "efficient" | "many" | "plain";

/** One remark under the opening numbers, chosen by what the plan is. */
export const LEDGER_LINES: Record<LedgerMood, Voiced> = {
  none: {
    crisgpt: ["The calendar has been unkind. One credit usually fixes that."],
    architect: ["No feasible break in this range. Increase the budget or widen the range."],
    unhinged: ["Nothing. Not one long weekend. Who designed this year."],
  },
  free: {
    crisgpt: ["Not a single credit spent. The Republic sponsors these.", "A national hero has contributed to your long weekend."],
    architect: ["Zero spend. All capacity provisioned by proclamation."],
    unhinged: ["Free days. Libre. Sulitin.", "The government is paying for your nap. Respect."],
  },
  one: {
    crisgpt: ["Your absence has been mathematically justified.", "The fiscal year will have to continue without you."],
    architect: ["One long outage. Easy to plan around, impossible to reach."],
    unhinged: ["Long enough for your Slack status to become a legend.", "May trabaho ka pa pagbalik. Probably."],
  },
  efficient: {
    crisgpt: ["An unusually efficient use of contractual benefits.", "Human Resources has requested access to this algorithm."],
    architect: ["Yield per credit well above the median. Auditable. Concerning."],
    unhinged: ["Isang leave. Apat na araw. Diskarte.", "This is the closest thing to a cheat code HR hasn't patched."],
  },
  many: {
    crisgpt: ["Your calendar has successfully unionized.", "A remarkable commitment to work-life imbalance, in your favor."],
    architect: ["Absence distributed across the year. Availability: eventually consistent."],
    unhinged: ["Hindi ka absent. Strategically unavailable ka.", "Your manager is typing. Your manager will keep typing."],
  },
  plain: {
    crisgpt: ["Your absence has been mathematically justified.", "Out of office. Still collecting experience."],
    architect: ["Plan valid. Risk: low. Morale: projected to improve."],
    unhinged: ["Sulitin ang leave. Hindi naman convertible sa youth.", "The backlog will still be there. It always is."],
  },
};

export function ledgerLine(f: { days: number; credits: number; breaks: number; ratio: number | null; longest: number }, model: ModelId): string {
  const mood: LedgerMood =
    f.days === 0 ? "none" : f.credits === 0 ? "free" : f.breaks === 1 && f.longest >= 9 ? "one" : f.ratio !== null && f.ratio >= 3.5 ? "efficient" : f.breaks >= 10 ? "many" : "plain";
  return voice(LEDGER_LINES[mood], model, `${f.days}:${f.credits}:${f.breaks}`);
}

/* --------------------------------------------------------- break names */

export interface BreakFacts {
  w: Window;
  /** Holiday names inside it. */
  holidays: string[];
  birthday: boolean;
  /** Longest break of the plan. */
  longest: boolean;
}

/**
 * Names that fit a break, most specific first. A name is a fact wearing a
 * costume: Holy Week only when Holy Week is in it, December only in
 * December, long names only for long breaks.
 */
function namesFor(f: BreakFacts): { specific: string[]; general: string[] } {
  const { w } = f;
  const paid = w.leave.length;
  const ratio = paid > 0 ? w.length / paid : 0;
  const has = (pattern: RegExp) => f.holidays.some((h) => pattern.test(h));
  const specific: string[] = [];
  if (f.birthday) specific.push("The Annual Respawn");
  if (has(/Maundy|Good Friday|Black Saturday/)) specific.push("Holy Week, Hold My Meetings");
  if (has(/Christmas|Rizal|Last Day|New Year/)) specific.push(monthOf(w.start) === 12 && monthOf(w.end) === 1 ? "The Great December Evacuation" : "The Noche Buena Protocol");
  if (has(/All Saints|All Souls/)) specific.push("Ghosting, Seasonally Appropriate");
  if (has(/Labor Day/)) specific.push("Labor Day, Observed Literally");
  if (has(/Independence/)) specific.push("A Declaration of Independence");
  if (has(/Heroes|Bonifacio|Kagitingan|Ninoy/)) specific.push("Heroically Unavailable");
  const general: string[] = [];
  if (paid === 0) general.push("Management's Long Weekend", "The Payroll-Sponsored Retreat", "Funded by Proclamation", "The National Productivity Incident");
  else if (w.length >= 14) general.push("Witness Protection Program", "An Unexpected Reduction in Headcount", "The Quietest Resignation", "The Sponsored Hibernation");
  else if (w.length >= 9) general.push("Executive Disappearance", "The Great Outlook Migration", "The Department of Missing Personnel", "Status: Away (Indefinitely)");
  else if (ratio >= 4) general.push("The Calendar Heist", "Operation Seen-Zone", "Read Receipts Disabled");
  else if (w.length >= 4) general.push("The Strategic Disconnect", "The Corporate Irish Goodbye", "The Disappearing Act", "A Brief Return to Humanity", "Scheduled Maintenance Window");
  else general.push("The Extended Lunch Break", "Operation Out-of-Office", "A Tactical Absence", "A Meeting That Could Have Been a Weekend");
  // the spares, for a plan with more breaks than names of their size
  general.push("The Unplanned Planned Outage", "The Sync You Declined", "A Brief Return to Humanity", "The Disappearing Act", "Operation Seen-Zone", "The Strategic Disconnect");
  return { specific, general };
}

/**
 * Names for every break of a plan, in date order, never the same twice.
 * A name that says what's in the break wins; otherwise the pick among names
 * of its size depends only on its own dates, so a break keeps its name while
 * the plan around it stays the same.
 */
export function breakNames(breaks: readonly BreakFacts[]): string[] {
  const used = new Set<string>();
  return breaks.map((f, i) => {
    const { specific, general } = namesFor(f);
    const fresh = specific.find((n) => !used.has(n));
    if (fresh) {
      used.add(fresh);
      return fresh;
    }
    const sized = general.slice(0, general.length - 6).filter((n) => !used.has(n));
    const rest = (sized.length > 0 ? sized : general).filter((n) => !used.has(n));
    const name = rest.length > 0 ? choose(rest, `${f.w.start}:${f.w.end}`) : `${general[0]} No. ${i + 1}`;
    used.add(name);
    return name;
  });
}

/* ------------------------------------------------------ the birthday */

export const RESPAWN: Voiced = {
  crisgpt: ["Congratulations on surviving another fiscal year.", "The company has graciously acknowledged your existence.", "Your annual software update has been scheduled."],
  architect: ["Annual system anniversary: scheduled downtime approved in the contract.", "Version bump: you++. Release window booked."],
  unhinged: ["Another lap around the sun. Management remains concerned.", "Your employment contract has temporarily recognized your humanity. Enjoy it, it won't last."],
};

/* --------------------------------------------- corporate weather advisory */

export interface WeatherFacts {
  w: Window;
  /** Calendar days since the previous break (or the plan's start). */
  before: number;
  holidays: string[];
  birthday: boolean;
  /** Days from today until it starts. */
  soon: number;
  /** A Monday of leave is in it. */
  monday: boolean;
}

export interface Condition {
  /** Two ASCII characters of sky. */
  sky: string;
  name: string;
}

/**
 * Satire, not a forecast: conditions read off the break's real calendar
 * (what's before it, what's in it), named like weather. No probabilities.
 */
export function conditions(f: WeatherFacts): Condition[] {
  const out: Condition[] = [];
  if (f.before >= 45) out.push({ sky: "//", name: `${f.before} days of uninterrupted work before it: a prolonged dry spell` });
  else if (f.before >= 21) out.push({ sky: "/ ", name: "Localized corporate fatigue" });
  if (f.monday) out.push({ sky: "~~", name: "Monday-induced atmospheric depression, avoided" });
  if (f.holidays.length > 0) out.push({ sky: "**", name: "Unusual atmospheric activity near a public holiday" });
  const nearPay = (() => {
    for (let d = f.w.start; d <= f.w.end; d++) if (dateOf(d) === 15 || dateOf(d + 1) === 1) return true;
    return false;
  })();
  if (nearPay) out.push({ sky: "°.", name: "A low-pressure system approaching payday" });
  if (monthOf(f.w.start) === 12) out.push({ sky: "::", name: "Acute calendar congestion" });
  if (f.w.length >= 9) out.push({ sky: "__", name: "Favorable conditions for remaining horizontal" });
  if (f.birthday) out.push({ sky: "'*", name: "A localized celebration" });
  if (f.soon >= 0 && f.soon <= 14) out.push({ sky: ">>", name: "A rapidly approaching long weekend" });
  if (out.length < 2) out.push({ sky: "..", name: "Scattered meetings, clearing by Friday" });
  return out.slice(0, 4);
}

export const ADVISORY: Record<"long" | "holiday" | "drought" | "soon" | "general", Voiced> = {
  drought: {
    crisgpt: ["Your body remembers what the timesheet forgets.", "A mysterious strain of corporate fatigue has entered the building.", "The probability of enthusiasm remains critically low."],
    architect: ["Sustained load without a maintenance window. Scheduling one.", "Throughput is down. Root cause: no weekends worth the name since the last break."],
    unhinged: ["May paparating na low-pressure area. Ikaw 'yon.", "Based on current projections, mukhang ayaw mo na.", "You've worked so long without a break your out-of-office reply has begun writing itself."],
  },
  holiday: {
    crisgpt: ["Unusual atmospheric activity has been detected near a public holiday.", "The Department of Labor has declined to comment on your spreadsheet.", "Symptoms of productivity are expected to subside near the proclamation."],
    architect: ["Holiday detected in the critical path. Leverage it.", "The proclamation does most of the work. You file the rest."],
    unhinged: ["A public holiday is approaching. So is your freedom. Coincidence? Legally, yes.", "The Palace signed this break. You're just countersigning."],
  },
  long: {
    crisgpt: ["Employee morale is expected to make landfall at approximately 5 PM.", "Conditions are expected to improve immediately after logging off.", "Favorable conditions for remaining horizontal."],
    architect: ["Extended outage window. Pager rotation: someone else's.", "Long-duration absence. Expect stakeholder turbulence."],
    unhinged: ["Conditions are expected to improve immediately after resignation. Or this. This is cheaper.", "A high-pressure system originating from upper management will find no one home."],
  },
  soon: {
    crisgpt: ["A rapidly approaching long weekend has been sighted.", "Your out-of-office reply has begun writing itself."],
    architect: ["T-minus two weeks. File the leave before the window closes.", "Lead time is short. File today."],
    unhinged: ["It's close. File the damn leave before someone books a sync.", "So close you can smell the unread notifications."],
  },
  general: {
    crisgpt: ["Management recommends hydration and another meeting.", "Scattered meetings, clearing by Friday.", "Symptoms appear to improve significantly upon closing Microsoft Teams."],
    architect: ["No anomalies. A routine, well-planned absence.", "Expected conditions: quiet Slack, full inbox, zero regrets."],
    unhinged: ["Symptoms improve dramatically upon closing Teams. Science.", "Mandatory fun has been cancelled due to your absence."],
  },
};

export function advisoryLine(f: WeatherFacts, model: ModelId): string {
  const kind = f.before >= 45 ? "drought" : f.soon >= 0 && f.soon <= 14 ? "soon" : f.holidays.length > 0 ? "holiday" : f.w.length >= 9 ? "long" : "general";
  return voice(ADVISORY[kind], model, `${f.w.start}:${f.w.end}`);
}

/* ------------------------------------------------- performance review */

export interface ReviewFacts {
  credits: number;
  available: number;
  days: number;
  breaks: number;
  longest: number;
  ratio: number | null;
  /** Long weekends made with leave. */
  engineered: number;
  weeksAdded: number;
  /** Longest stretch between breaks of three days or more. */
  drought: number;
  birthday: boolean;
  mode: Mode;
  strategy: StrategyId;
  /** Months with a long weekend or better starting in them. */
  months: number;
}

/** The overall rating: what kind of absence this plan is, never a judgement of a person. */
export function rating(f: ReviewFacts): string {
  if (f.days === 0) return "Suspiciously Available";
  if (f.mode === "boss" && f.days >= 30) return "Human Resources' Final Boss";
  if (f.credits === 0) return "Meets Minimum Presence";
  if (f.longest >= 21) return "Operationally Missing";
  if (f.longest >= 14) return "Calendar Fugitive";
  if (f.strategy === "fourday" && f.weeksAdded >= 6) return "Technically Still Employed";
  if (f.strategy === "intermittent") return f.breaks >= 10 ? "Professionally Intermittent" : "Exceptionally Unavailable";
  if (f.ratio !== null && f.ratio >= 4) return "An Out-of-Office Visionary";
  if (f.birthday) return "Employee of the Month, Pending Location";
  if (f.breaks >= 10) return "Exceptionally Unavailable";
  if (f.days >= 40) return "Exceeds Absence Expectations";
  if (f.available > f.credits) return "A Strategic Liability to Attendance";
  return "Exceeds Absence Expectations";
}

/** The stamp across the review: the strategy, as a filing clerk would mark it. */
export const STAMPS: Record<StrategyId, string> = {
  witness: "Presumed missing",
  return: "Audited · efficient",
  annual: "Out of office",
  intermittent: "Intermittent",
  fourday: "Part-time energy",
  government: "State sponsored",
  fugitive: "Weather permitting",
};

/** The made-up ones, from the real ones. Labelled as such on the page. */
export function satire(f: ReviewFacts): [string, string][] {
  return [
    ["Shareholder sentiment", f.ratio === null ? "Indifferent" : f.ratio >= 4 ? "Hostile" : f.ratio >= 3 ? "Deeply concerned" : "Cautiously optimistic"],
    ["Corporate loyalty", f.available > f.credits ? "Under review" : "Pending investigation"],
    ["Calendar visibility", f.breaks >= 10 ? "Intermittent" : f.breaks >= 4 ? "Partly cloudy" : "Mostly visible"],
    ["Flight risk", f.longest >= 14 ? "International" : f.longest >= 9 ? "Regional" : f.longest >= 5 ? "Domestic" : "Grounded"],
    ["Succession planning", f.longest >= 14 ? "Accelerated" : f.days >= 40 ? "Quietly underway" : "Not yet necessary"],
    ["Managerial confidence", f.days >= 30 ? "Last seen typing" : "Stable"],
    ["Meeting attendance", f.weeksAdded >= 8 ? "An unfortunate casualty" : f.breaks >= 6 ? "Selective" : "Regrettably high"],
    ["Knowledge transfer", f.longest >= 9 ? "Strongly recommended" : "Optional, for now"],
    ["Availability forecast", f.strategy === "fourday" ? "Four days out of five" : f.breaks >= 10 ? "Partly employed" : "Mostly present"],
    ["Outlook status", f.days >= 40 ? "Permanently yellow" : f.days >= 15 ? "Frequently yellow" : "Green, suspiciously"],
  ];
}

export const REMARKS: Record<"absent" | "lean" | "longest" | "birthday" | "plain", Voiced> = {
  absent: {
    crisgpt: ["Unfortunately, we were unable to locate you for your performance review.", "Your contributions to reducing office electricity consumption have been substantial.", "Your manager would like to discuss these results. Your next available slot is in February."],
    architect: ["Availability SLO deliberately missed. Postmortem scheduled for never.", "The organization has identified you as a key dependency. This was their first mistake."],
    unhinged: ["We couldn't find you for this review. Honestly? Iconic.", "Your manager wants to discuss these results. Your calendar says no. Your calendar is right."],
  },
  lean: {
    crisgpt: ["You have demonstrated exceptional resourcefulness in the strategic allocation of your own absence.", "Congratulations. You have successfully converted contractual obligations into personal freedom."],
    architect: ["Maximum return on the minimum spend. The finance team would be proud, if they knew.", "Efficient. Auditable. Deeply concerning to management."],
    unhinged: ["You squeezed the calendar until it paid you back. Legend.", "Turning a benefits package into free days like a goddamn alchemist."],
  },
  longest: {
    crisgpt: ["Your ability to remain employed under these conditions warrants further study.", "Colleagues report a vague memory of you."],
    architect: ["One long outage, planned and communicated. Textbook.", "Single long absence: easy to plan around, impossible to reach."],
    unhinged: ["Gone long enough for a re-org to happen without you. Perfect.", "By the time you're back, three people will have your job title."],
  },
  birthday: {
    crisgpt: ["The company has graciously acknowledged your existence, once.", "Another successful revolution around the sun. Management remains concerned."],
    architect: ["Annual anniversary leave: utilized as designed.", "Birthday leave consumed within its eligibility window. Compliance: full."],
    unhinged: ["You used your birthday leave. On your birthday. Revolutionary.", "Happy birthday. The company's gift was a day it had already promised you in writing."],
  },
  plain: {
    crisgpt: ["Meets every expectation, including the low ones.", "A respectable, defensible plan. Your manager would sign it without reading it."],
    architect: ["Conservative allocation. Low risk, moderate reward.", "Nothing here will trigger an audit."],
    unhinged: ["Respectable. Boring. Employable. Ugh.", "You could do worse. You could also do better. Try HR's Final Boss."],
  },
};

export function remark(f: ReviewFacts, model: ModelId): string {
  const kind = f.days === 0 ? "plain" : f.birthday ? "birthday" : f.longest >= 14 ? "longest" : f.ratio !== null && f.ratio >= 3.5 ? "lean" : f.days >= 30 ? "absent" : "plain";
  return voice(REMARKS[kind], model, `${f.days}:${f.credits}:${f.breaks}:${f.longest}`);
}

/** Unhinged can't keep it in: the tools' own commentary is its business. */
export const COMMENTARY = [
  "Corporate loyalty remains unaffected. Allegedly.",
  "Your manager has been informed by nobody.",
  "Out-of-office message drafted in your heart.",
  "Slack will survive. It always has.",
  "The backlog will still be there. That is the one guarantee in this industry.",
  "Mandatory fun has been rescheduled around you.",
  "The stand-up will stand up without you.",
];

/* ------------------------------------------------------- real weather */

export type Sky = "sunny" | "rainy" | "hot" | "cloudy" | "cool" | "unknown";

/** What the weather says, in the voice. Only ever chosen from the conditions shown beside it. */
export const SKY_LINES: Record<Sky, Voiced> = {
  sunny: {
    crisgpt: ["The sun is out. You should be too.", "Vitamin D has entered the benefits package.", "Clear skies. Your calendar is equally clear."],
    architect: ["Solar uptime: high. Recommend outdoor deployment.", "Clear conditions. Visibility of you: zero, as designed."],
    unhinged: ["The sun is out. Go be a lizard on a rock.", "Vitamin D: free. Your manager: not invited."],
  },
  rainy: {
    crisgpt: ["You have successfully escaped your employer. Unfortunately, the atmosphere has other plans.", "Excellent conditions for cancelling plans you never wanted.", "Your annual leave has been converted into a water-based activity."],
    architect: ["Precipitation in the critical path. Consider an indoor fallback.", "Wet conditions. Escape succeeded; outdoor scope descoped."],
    unhinged: ["You escaped work and walked straight into a cloud's personal vendetta.", "Rain. At least it's not a stand-up."],
  },
  hot: {
    crisgpt: ["Congratulations. You have escaped corporate hell and entered the physical edition.", "Management is no longer the hottest thing breathing down your neck."],
    architect: ["Thermal load exceeds comfort thresholds. Schedule shade.", "High heat. Hydration is now a dependency."],
    unhinged: ["It's hotter than the server room. Hydrate or perish.", "The sun wants to file a complaint about you personally."],
  },
  cloudy: {
    crisgpt: ["Visibility is low. An excellent time to disappear.", "Overcast. Ideal cover for an escape."],
    architect: ["Low visibility. Detection risk minimal.", "Cloud cover nominal. Absence remains undetected."],
    unhinged: ["Grey skies. Nobody will see you leave. Perfect.", "It's cloudy, which matches your feelings about Mondays."],
  },
  cool: {
    crisgpt: ["Favorable sleeping conditions detected. Productivity has been postponed.", "Hoodie weather. The only dress code worth following."],
    architect: ["Cool temperatures. Sleep throughput expected to peak.", "Ambient temperature optimal for remaining horizontal."],
    unhinged: ["Blanket weather. Your bed has been promoted to manager.", "Cool enough to sleep twelve hours and call it self-care."],
  },
  unknown: {
    crisgpt: ["Our meteorologist is also on leave.", "Atmospheric intelligence unavailable. Your hatred of Mondays remains confirmed."],
    architect: ["Weather data: unavailable. Plan proceeds on the calendar alone.", "No data. Assumptions: none. Optimism: also none."],
    unhinged: ["No weather data. The forecast is: you, not at work. That's enough.", "The weather service ghosted us. Respect, honestly."],
  },
};

/** The made-up row under the real ones. */
export function visibility(days: number): string {
  return days >= 9 ? "Critically low" : days >= 5 ? "Low" : days >= 4 ? "Patchy" : "Intermittent";
}

/** Bed Rot's own lines, when the conditions really suit it. */
export const BEDROT_LINES: Voiced = {
  crisgpt: ["Optimal conditions for remaining horizontal.", "Excellent weather for completing a 90-hour RPG.", "Outdoor productivity has been suspended."],
  architect: ["Indoor operations favored. Blanket fort: approved.", "Optimal environment for a long-running single-player campaign."],
  unhinged: ["Perfect weather to rot in bed and feel nothing. Living the dream.", "It's raining. Your 90-hour RPG has been waiting for this."],
};

/** "Find a better window": what each alternative is, in the voice. */
export const BETTER_LINES: Voiced = {
  crisgpt: ["Same leave. Same freedom. Less atmospheric betrayal.", "Management remains disappointed. The weather has improved.", "Consider disappearing under more favorable circumstances."],
  architect: ["Equivalent leave spend. Improved environmental conditions.", "Re-scheduled against the historical record."],
  unhinged: ["Your original itinerary has been rejected by the atmosphere.", "Same leave, better sky. Don't waste a vacation on a monsoon."],
};

/* ------------------------------------------------------------ insights */

export type InsightId = "local" | "one-credit" | "rescue" | "sentence" | "collision" | "reentry" | "payday" | "crowd" | "disruption" | "government" | "parttimer" | "month" | "incident" | "sabbatical";

/** Each insight's heading: the label on the fact, never the fact. */
export const INSIGHT_HEADS: Record<InsightId, readonly string[]> = {
  local: ["Unclaimed freedom detected", "Jurisdictional advantage", "Local government assistance", "Bonus disappearance unlocked"],
  "one-credit": ["The one-credit miracle"],
  rescue: ["Leave credit rescue"],
  sentence: ["The longest sentence"],
  collision: ["Holiday collision report"],
  reentry: ["Soft re-entry"],
  payday: ["The payroll alignment"],
  crowd: ["Peak exodus"],
  disruption: ["Civilization advisory"],
  government: ["The government contribution"],
  parttimer: ["The accidental part-timer"],
  month: ["The month management will remember"],
  incident: ["The productivity incident"],
  sabbatical: ["The almost sabbatical"],
};

export const heading = (id: InsightId, seed: number) => choose(INSIGHT_HEADS[id], seed);

/** The remark under an insight: commentary, set apart, never a fact. */
export const INSIGHT_LINES: Record<InsightId, Voiced> = {
  local: {
    crisgpt: ["Your local government has made an unexpected contribution to your mental wellbeing.", "Your employer was hoping you wouldn't notice.", "Civic pride, converted into days off."],
    architect: ["Jurisdiction-specific capacity identified and allocated.", "Local calendar merged upstream. No conflicts."],
    unhinged: ["Your city council just paid for part of your vacation. Thank them by leaving.", "Your employer was absolutely hoping you wouldn't notice."],
  },
  "one-credit": {
    crisgpt: ["One leave credit is currently doing the work of an entire department.", "An unusually productive use of your absence."],
    architect: ["Highest yield per unit of leave on the calendar.", "Minimal input, maximal output. Ship it."],
    unhinged: ["One credit. Whole long weekend. This is the closest thing to a cheat code HR hasn't patched.", "One leave credit, punching way above its pay grade."],
  },
  rescue: {
    crisgpt: ["These leave credits are approaching their natural death.", "Rescue them before they become shareholder value."],
    architect: ["Unused allocation scheduled for deprecation.", "Credits nearing end-of-life. Recommend immediate deployment."],
    unhinged: ["Use them or watch them become shareholder value. Your call, martyr.", "Leave credits dying of neglect. Be the hero they need."],
  },
  sentence: {
    crisgpt: ["The longest sentence in your employment contract.", "This period contains an unreasonable amount of character development.", "Your nervous system has filed a formal complaint."],
    architect: ["Maximum interval between scheduled recoveries, flagged.", "Uneven distribution of rest detected."],
    unhinged: ["That's not a quarter, that's a prison term.", "Your nervous system has filed a formal complaint, and honestly, fair."],
  },
  collision: {
    crisgpt: ["The calendar has committed an act of aggression.", "Your weekend has absorbed a public holiday without compensation from this calculator."],
    architect: ["Holiday capacity lost to overlap. No remediation available.", "Collisions logged. The calendar does not issue refunds."],
    unhinged: ["Holidays on a Saturday. Who approved this.", "The calendar just stole from you and nobody's getting arrested."],
  },
  reentry: {
    crisgpt: ["An elegant transition back into captivity.", "Your return to civilization has been limited to a brief guest appearance."],
    architect: ["Graceful re-entry: minimal working days before the next rest period.", "Soft landing configured."],
    unhinged: ["Show up, nod twice, leave again.", "A cameo, not a comeback."],
  },
  payday: {
    crisgpt: ["Capitalism has temporarily authorized your happiness.", "Your salary and your absence have reached an agreement.", "Your financial confidence is expected to peak shortly before reality intervenes."],
    architect: ["Liquidity and availability aligned.", "Funds and freedom scheduled in sequence."],
    unhinged: ["Get paid, get gone.", "Your wallet and your out-of-office are finally on speaking terms."],
  },
  crowd: {
    crisgpt: ["Everyone else had the same idea. Bring snacks for the queue.", "You will not be alone out there."],
    architect: ["Shared capacity window: expect contention.", "Peak demand, by calendar alone."],
    unhinged: ["The entire country is escaping with you. Good luck at the terminal.", "Bring patience. And a folding chair."],
  },
  government: {
    crisgpt: ["A national hero has contributed to your long weekend.", "Funded entirely by proclamations and the passage of time."],
    architect: ["Zero-cost capacity, provisioned by the Office of the President.", "Free tier. No credit card required."],
    unhinged: ["The Republic is paying for your nap. Salute.", "Libre 'to. Sulitin."],
  },
  parttimer: {
    crisgpt: ["Management has described this as an emerging pattern.", "You have optimized yourself out of several meetings."],
    architect: ["Four-day weeks, piloted without a steering committee.", "Throughput per week reduced. By design."],
    unhinged: ["Part-time energy, full-time salary. Diskarte.", "Somewhere, a recurring meeting has lost an attendee. Several times."],
  },
  month: {
    crisgpt: ["The department has been advised to develop independence.", "Please ensure that somebody knows how production works."],
    architect: ["Peak absence concentrated in one month. Plan the handover.", "Knowledge transfer: strongly recommended."],
    unhinged: ["That month, you are a rumor.", "Hindi ka absent. Strategically unavailable ka."],
  },
  incident: {
    crisgpt: ["Operations will resume when morale improves.", "The fiscal year will have to continue without you."],
    architect: ["Lowest scheduled availability of the year. Incident ticket pre-filed.", "Capacity dip detected. Root cause: you."],
    unhinged: ["The quarterly report will mention this month in a whisper.", "The backlog will still be there. It always is."],
  },
  sabbatical: {
    crisgpt: ["Your manager is typing.", "An unusually efficient use of contractual benefits."],
    architect: ["Single long outage available on request. Same budget.", "Alternative topology: one long break instead of many short ones."],
    unhinged: ["Long enough for a reorg to happen without you.", "Sulitin ang leave. Hindi naman convertible sa youth."],
  },
  disruption: {
    crisgpt: ["Your physical presence in the office has become an increasingly expensive philosophical question.", "Your commute has acquired a side quest.", "Your employer remains optimistic about your arrival."],
    architect: ["External dependency degraded on the commute path.", "Expect latency on the route to the office."],
    unhinged: ["EDSA has requested that you reconsider.", "The road to the office is closed. The universe is telling you something."],
  },
};
