/**
 * Every command a visitor can type, for the end-to-end journeys. Kept as
 * plain data so Playwright can read it without the bundler;
 * src/terminal/e2e-coverage.test.ts fails when the registry gains a command
 * that isn't here, so nothing new escapes the journeys.
 */
export const SLASH_COMMANDS = [
  // explore
  "home",
  "contraband",
  "about",
  "contact",
  "coping",
  // coping mechanisms
  "escape",
  "focus",
  "payday",
  "capitalism",
  "underpaid",
  "meanwhile",
  "dsm",
  "json",
  "cron",
  "regex",
  "duck",
  "greet",
  "decide",
  "sos",
  "privacy",
  // shortcuts onto them
  "holidays",
  "longweekends",
  "leaves",
  "pomodoro",
  "break",
  "time",
  "timezone",
  "meeting",
  "epoch",
  "dice",
  "coin",
  "pick",
  // hidden skills
  "wish",
  "http",
  "deploy",
  "touch-grass",
  // the terminal's own
  "help",
  "how",
  "ls",
  "whoami",
  "hire",
  "joke",
  // eggs
  "sudo",
  "noodles",
  "coffee",
  "therapy",
  "microservices",
  "rust",
  "kafka",
  "exit",
  "game",
  "forbidden",
  "2am",
  "vim",
  "rm",
  "git",
  "ping",
  "date",
  "echo",
  "pwd",
  "konami",
  // last: it empties the transcript
  "clear",
] as const;

/** Preferences: no block, only a quiet notice. */
export const PREFERENCES = ["model", "effort", "theme"] as const;

/** Names the terminal gives its own answers to plain language; nobody types them. */
export const INTERNAL = ["topic", "meta", "greeting", "thanks", "fallback", "notfound", "clarify"] as const;

/** Plain words, no slash: each must get an answer, never a failure. */
export const PLAIN = ["hello", "thanks", "why noodles?", "how does this site work?", "I'm bored", "salary", "what is cron", "qwertyuiop asdf"] as const;
