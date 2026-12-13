/**
 * Splits a skill's arguments into plain words and --flags.
 *   ["2027", "--budget", "5", "--month=december", "--tentative"]
 *   → { words: ["2027"], flags: { budget: "5", month: "december", tentative: true } }
 * A flag takes the next word as its value unless that word is another flag.
 */
export interface ParsedArgs {
  words: string[];
  flags: Record<string, string | true>;
}

export function parseArgs(args: readonly string[]): ParsedArgs {
  const words: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const match = /^--?([a-z][a-z0-9-]*)(?:=(.*))?$/i.exec(arg);
    if (!match) {
      words.push(arg);
      continue;
    }
    const key = match[1].toLowerCase();
    if (match[2] !== undefined) flags[key] = match[2];
    else if (i + 1 < args.length && !args[i + 1].startsWith("-")) flags[key] = args[++i];
    else flags[key] = true;
  }
  return { words, flags };
}

export function flagNumber(value: string | true | undefined, min: number, max: number): number | undefined {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n >= min && n <= max ? n : undefined;
}
