/**
 * The human step behind /sos: list the numbers no person has confirmed yet,
 * and record a confirmation once you have looked at the official source
 * yourself. The page says "read" for an entry an AI research assistant
 * checked and "confirmed" only for one a person did, so this is the only way
 * an entry becomes "confirmed". Run it by hand; never from a workflow.
 *
 *   node scripts/sos-review.mjs                      # what is awaiting a person, with sources
 *   node scripts/sos-review.mjs confirm <id> --seen 2026-12-20
 *                                                    # you saw every number of <id> on its source that day
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIR = path.join(ROOT, "src/skills/sos/registry");
// national.json, ncr.json and lgu/<PSGC>.json
const files = fs
  .readdirSync(DIR, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith(".json"))
  .sort();
const load = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));

const [command, id] = process.argv.slice(2);

if (command === "confirm") {
  const seenAt = process.argv.indexOf("--seen");
  const seen = seenAt > 0 ? process.argv[seenAt + 1] : "";
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(seen) || Date.parse(seen) > Date.now()) {
    console.error("usage: node scripts/sos-review.mjs confirm <id> --seen YYYY-MM-DD   (the day you saw it on the source; not in the future)");
    process.exit(1);
  }
  for (const file of files) {
    const data = load(file);
    const contact = data.contacts.find((c) => c.id === id);
    if (!contact) continue;
    contact.checked = seen;
    contact.checkedBy = "person";
    if (data.updated < seen) data.updated = seen;
    fs.writeFileSync(path.join(DIR, file), `${JSON.stringify(data, null, 2)}\n`);
    console.log(`${id}: confirmed by a person on ${seen} (${file}). Run npm test, then commit with the source in the message.`);
    process.exit(0);
  }
  console.error(`No entry called ${id}.`);
  process.exit(1);
}

let waiting = 0;
for (const file of files) {
  for (const c of load(file).contacts) {
    if (c.status === "unconfirmed" || c.checkedBy === "person") continue;
    waiting++;
    const numbers = c.channels.filter((ch) => ch.type !== "web").map((ch) => `${ch.value}${ch.source ? ` (on ${ch.source})` : ""}`);
    console.log(`${c.id}  ${c.org}: ${c.service}`);
    console.log(`  ${numbers.join(" · ") || "(website only)"}`);
    console.log(`  ${c.source}${c.also?.length ? `\n  also: ${c.also.join(", ")}` : ""}`);
    console.log(`  read by an assistant on ${c.checked}${c.status === "conflict" ? `; sources differ: ${c.note}` : ""}\n`);
  }
}
console.log(waiting ? `${waiting} entries are awaiting a person. Open each source, check every number, then: node scripts/sos-review.mjs confirm <id> --seen <date>` : "Every number shown has been confirmed by a person.");
