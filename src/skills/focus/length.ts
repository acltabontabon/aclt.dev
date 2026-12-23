/**
 * A length of time as people say it, in whole minutes: "25", "25m", "1 hour",
 * "1h30", "an hour and a half", "90 seconds". Shared by the catalogue (what a
 * plain question asks for) and the timer (what was typed after /focus), so
 * neither can take "1 hour" for one minute.
 */
export function minutesIn(text: string): number | undefined {
  const said = text.toLowerCase().replace(/[–—-]/g, " ").replace(/\s+/g, " ").trim();
  if (/^\d{1,4}$/.test(said)) return Number(said);
  if (/\b(an?|one|1|isang) (hour|oras) and a half\b/.test(said)) return 90;
  if (/\bhalf (an )?hour\b|\bkalahating oras\b/.test(said)) return 30;
  if (/\bquarter (of an )?hour\b/.test(said)) return 15;
  const hours = /\b(\d{1,2}(?:\.\d+)?) ?(?:h|hrs?|hours?|oras)(?: ?(?:and )?(\d{1,2}) ?(?:m|mins?|minutes?|minuto)?)?\b/.exec(said);
  if (hours) return Math.round(Number(hours[1]) * 60) + Number(hours[2] ?? 0);
  if (/\b(an|one|isang) (hour|oras)\b/.test(said)) return 60;
  const minutes = /\b(\d{1,4}(?:\.\d+)?) ?(?:m|mins?|minutes?|minuto)\b/.exec(said);
  if (minutes) return Math.max(1, Math.round(Number(minutes[1])));
  const seconds = /\b(\d{1,5}) ?(?:s|secs?|seconds?)\b/.exec(said);
  // the timer counts whole minutes; a short one is a minute
  if (seconds) return Math.max(1, Math.round(Number(seconds[1]) / 60));
  return undefined;
}
