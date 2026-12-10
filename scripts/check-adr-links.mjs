#!/usr/bin/env node
// Checks that every "Amends" or "Supersedes" of an ADR has its back-link (docs/principles.md, point 5).
//
// When ADR-B's header has "- **Amends:**" or "- **Supersedes:**" naming ADR-A, then
//   - ADR-A's header (the lines before its first "## " heading) must name ADR-B, in its
//     "- **Status:**" or "- **Amended by:**" line, and
//   - the Status column of ADR-A's row in docs/adr/README.md must name B (as "0026").
// A link to a document that is not an ADR (e.g. ../workflows.md) is not checked.
//
// Usage: node scripts/check-adr-links.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = new URL("../docs/adr/", import.meta.url).pathname;

const headers = new Map(); // "0001" -> header lines
for (const file of readdirSync(DIR)
  .filter((f) => /^\d{4}-.*\.md$/.test(f))
  .sort()) {
  const lines = readFileSync(join(DIR, file), "utf8").split("\n");
  const end = lines.findIndex((line) => line.startsWith("## "));
  headers.set(file.slice(0, 4), end < 0 ? lines : lines.slice(0, end));
}

const statusColumn = new Map(); // "0001" -> the README row's last cell
for (const line of readFileSync(join(DIR, "README.md"), "utf8").split("\n")) {
  const m = /^\| \[(\d{4})\]\(.*\| ([^|]*) \|$/.exec(line);
  if (m) statusColumn.set(m[1], m[2]);
}

const linkedAdrs = (line) => [...line.matchAll(/\]\((\d{4})-[^)]*\.md\)/g)].map((m) => m[1]);
const field = (lines, names) => lines.filter((line) => names.some((name) => line.startsWith(`- **${name}:**`)));

const problems = [];
for (const [newer, lines] of headers) {
  for (const older of new Set(field(lines, ["Amends", "Supersedes"]).flatMap(linkedAdrs))) {
    if (!headers.has(older)) {
      problems.push(`ADR-${newer} amends ADR-${older}, which does not exist`);
      continue;
    }
    if (!field(headers.get(older), ["Status", "Amended by"]).flatMap(linkedAdrs).includes(newer))
      problems.push(`ADR-${older}: its header has no "Amended by" (or Status) link to ADR-${newer}, which amends it`);
    if (!new RegExp(`\\b${newer}\\b`).test(statusColumn.get(older) ?? ""))
      problems.push(`docs/adr/README.md: the Status of ${older} does not mention ${newer}, which amends it`);
  }
}
for (const adr of headers.keys()) if (!statusColumn.has(adr)) problems.push(`docs/adr/README.md: no row for ${adr}`);

if (problems.length) {
  console.error(`ADR back-links are missing (docs/principles.md, point 5):\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`ADR links are consistent (${headers.size} ADRs).`);
