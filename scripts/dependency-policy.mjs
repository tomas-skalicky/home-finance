#!/usr/bin/env node
// Applies the dependency policy (docs/workflows.md, "Dependency policy"):
//   - Use only versions published at least MIN_AGE_DAYS days ago,
//   - unless the version fixes a vulnerability with a CVSS score of SECURITY_SCORE or more.
// Every version it writes is exact ("1.2.3", no "~" or "^"): direct dependencies in the workspace
// manifests and overrides alike (SCN-DEP-POLICY).
//
// Usage:
//   node scripts/dependency-policy.mjs audit   [--dry-run]              fix vulnerabilities
//   node scripts/dependency-policy.mjs upgrade [--dry-run] [--no-major] upgrade direct dependencies
//
// Writes a Markdown report to automation-report.md (the pull request body), appends it to the
// GitHub job summary, and sets the output "changed" (true when package files changed).
// Needs only Node.js and npm.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

export const MIN_AGE_DAYS = 14;
export const SECURITY_SCORE = 7;
// Major versions that must not be taken, with the reason. Lift a hold together with its ADR.
export const HOLDS = {
  typescript: { belowMajor: 7, reason: "vue-tsc does not support TypeScript 7 yet (ADR-0004)" },
  "@types/node": { belowMajor: 23, reason: "CI and local development run Node.js 22" },
};
const WORKSPACE_MANIFESTS = ["package.json", "app/package.json", "packages/rules/package.json"];
const PACKAGE_FILES = [...WORKSPACE_MANIFESTS, "package-lock.json"];
// Score when an advisory has no CVSS score.
const SEVERITY_SCORES = { critical: 9.0, high: 7.5, moderate: 5.0, low: 3.0, info: 0 };

const DAY = 86_400_000;

// ---------- semver (just what this script needs; prereleases are never chosen) ----------
export function parseVersion(text) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(text).trim());
  return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ?? null } : null;
}
export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  return x.major - y.major || x.minor - y.minor || x.patch - y.patch;
}
// "1.2.3" → { prefix: "", version: "1.2.3" }. A leftover "~" or "^" is accepted (and replaced by an
// exact version when the dependency is upgraded); other forms (">=", "*", "workspace") → null.
export function parseSpec(spec) {
  const m = /^([~^]?)(\d+\.\d+\.\d+)$/.exec(String(spec).trim());
  return m ? { prefix: m[1], version: m[2] } : null;
}

// ---------- npm ----------
function npm(args, { json = false, allowFailure = false } = {}) {
  try {
    const out = execFileSync("npm", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    return json ? JSON.parse(out || "{}") : out;
  } catch (e) {
    // npm audit exits non-zero when it finds vulnerabilities but still prints the report.
    if (allowFailure && e.stdout) return json ? JSON.parse(e.stdout) : e.stdout;
    throw e;
  }
}

const timesCache = new Map();
function publishTimes(name) {
  if (!timesCache.has(name)) {
    const result = npm(["view", name, "time", "--json"], { json: true });
    // npm 10 prints { version: date }, npm 12 wraps it in a list.
    timesCache.set(name, Array.isArray(result) ? (result[0] ?? {}) : result);
  }
  return timesCache.get(name);
}

export function cutoff(now = Date.now()) {
  return new Date(now - MIN_AGE_DAYS * DAY);
}

// Stable versions of a package old enough under the policy (or all, when allowRecent).
export function allowedVersions(times, { allowRecent, before }) {
  return Object.entries(times)
    .filter(([version, time]) => parseVersion(version)?.pre === null && (allowRecent || new Date(time) <= before))
    .map(([version]) => version)
    .sort(compareVersions);
}

// Newest allowed version in the same major as `current` and newer than it, or null. Direct
// dependencies are pinned exactly, so "npm audit fix" cannot move them; this picks the version the
// audit pins instead, staying within the major like "npm audit fix" without --force.
export function sameMajorFix(times, current, { allowRecent, before }) {
  const { major } = parseVersion(current);
  const target = allowedVersions(times, { allowRecent, before })
    .filter((v) => parseVersion(v).major === major)
    .at(-1);
  return target && compareVersions(target, current) > 0 ? target : null;
}

// Pins newer than the cut-off. "npm install/update --before" cannot resolve an exact version
// published after the cut-off, so the lockfile refresh skips --before while any exists.
export function recentPins(pins, timesOf, before) {
  return pins.filter(({ name, version }) => {
    const time = timesOf(name)[version];
    return time !== undefined && new Date(time) > before;
  });
}

// ---------- manifests ----------
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
// Every registry dependency of the workspace manifests: { manifestPath, field, name, spec }.
function directDependencies() {
  return WORKSPACE_MANIFESTS.flatMap((manifestPath) => {
    const manifest = readJson(manifestPath);
    return ["dependencies", "devDependencies"].flatMap((field) =>
      Object.entries(manifest[field] ?? {})
        .filter(([name]) => !name.startsWith("@home-finance/"))
        .map(([name, spec]) => ({ manifestPath, field, name, spec })),
    );
  });
}
// Exact versions pinned now: direct dependencies and root overrides.
function currentPins() {
  const overrides = Object.entries(readJson("package.json").overrides ?? {}).map(([name, spec]) => ({ name, spec }));
  return [...directDependencies(), ...overrides]
    .map(({ name, spec }) => ({ name, version: parseSpec(spec)?.version }))
    .filter((p, i, all) => p.version && all.findIndex((q) => q.name === p.name && q.version === p.version) === i);
}

// Vulnerabilities from npm audit, each with its highest score (CVSS, or the severity's score).
export function auditVulnerabilities() {
  const report = npm(["audit", "--json"], { json: true, allowFailure: true });
  return Object.values(report.vulnerabilities ?? {}).map((v) => {
    const advisories = v.via.filter((x) => typeof x === "object");
    const scores = advisories.map((a) => (a.cvss?.score > 0 ? a.cvss.score : (SEVERITY_SCORES[a.severity] ?? 0)));
    return {
      name: v.name,
      severity: v.severity,
      score: Math.max(SEVERITY_SCORES[v.severity] ?? 0, ...scores),
      isDirect: v.isDirect,
      range: v.range,
      advisories: advisories.map((a) => ({ title: a.title, url: a.url, score: a.cvss?.score > 0 ? a.cvss.score : SEVERITY_SCORES[a.severity] })),
    };
  });
}

// ---------- report ----------
const lines = [];
const say = (line = "") => {
  lines.push(line);
  console.log(line);
};
function finish(changed) {
  const report = lines.join("\n") + "\n";
  writeFileSync("automation-report.md", report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}
function packageFilesChanged() {
  return execFileSync("git", ["status", "--porcelain", "--", ...PACKAGE_FILES], { encoding: "utf8" }).trim() !== "";
}
const vulnTable = (vulns) => [
  "| Package | Severity | Score | Advisories |",
  "|---|---|---|---|",
  ...vulns.map((v) => `| \`${v.name}\` ${v.range} | ${v.severity} | ${v.score} | ${v.advisories.map((a) => `[${a.title}](${a.url})`).join("<br>")} |`),
];

// ---------- audit ----------
function audit({ dryRun }) {
  const before = cutoff();
  say(`## Security audit`);
  say();
  say(
    `Policy: versions published before ${before.toISOString().slice(0, 10)} (${MIN_AGE_DAYS} days), unless they fix a vulnerability with a score of ${SECURITY_SCORE} or more.`,
  );
  say();
  const found = auditVulnerabilities();
  if (found.length === 0) {
    say("No known vulnerabilities. ✅");
    return finish(false);
  }
  say(`### Found`);
  say();
  vulnTable(found).forEach((l) => say(l));
  say();
  if (dryRun) {
    say("_Dry run: nothing changed._");
    return finish(false);
  }

  // 1. Fixes within the allowed ranges, from versions old enough.
  npm(["audit", "fix", `--before=${before.toISOString()}`], { allowFailure: true });
  // 2. Serious ones: any fix within the allowed ranges, however recent.
  if (auditVulnerabilities().some((v) => v.score >= SECURITY_SCORE)) npm(["audit", "fix"], { allowFailure: true });
  // 3. Direct dependencies are pinned exactly, so npm audit fix leaves them: pin each vulnerable one
  //    to the newest allowed version of its major (any recent one for a serious vulnerability).
  const pinned = [];
  const directVulns = auditVulnerabilities().filter((x) => x.isDirect);
  for (const dep of directDependencies()) {
    const v = directVulns.find((x) => x.name === dep.name);
    const current = parseSpec(dep.spec)?.version;
    if (!v || !current) continue;
    const target = sameMajorFix(publishTimes(dep.name), current, { allowRecent: v.score >= SECURITY_SCORE, before });
    if (!target) continue;
    const manifest = readJson(dep.manifestPath);
    manifest[dep.field][dep.name] = target;
    writeJson(dep.manifestPath, manifest);
    pinned.push(`\`${dep.name}\` ${dep.spec} → ${target} (${dep.manifestPath})`);
  }
  if (pinned.length > 0) npm(["install"]);
  // 4. Serious ones still open need a version outside the range the depending package allows:
  //    override it with an exact version.
  const overrides = [];
  for (const v of auditVulnerabilities().filter((x) => x.score >= SECURITY_SCORE && !x.isDirect)) {
    const latest = allowedVersions(publishTimes(v.name), { allowRecent: true, before }).at(-1);
    if (!latest) continue;
    const root = readJson("package.json");
    root.overrides = { ...(root.overrides ?? {}), [v.name]: latest };
    writeJson("package.json", root);
    // "npm install" keeps the locked version despite a new override; "npm update" applies it.
    npm(["update", v.name]);
    overrides.push(`\`${v.name}\` → \`${latest}\``);
  }

  const remaining = auditVulnerabilities();
  say(`### Result`);
  say();
  if (pinned.length > 0) {
    say(`Direct dependencies pinned to a fixed version: ${pinned.join(", ")}.`);
    say();
  }
  if (overrides.length > 0) {
    say(
      `Overrides added in the root \`package.json\` (a fix outside the range the depending package allows): ${overrides.join(", ")}. Remove each once the depending package allows the fixed version.`,
    );
    say();
  }
  if (remaining.length === 0) say("All vulnerabilities fixed. ✅");
  else {
    say("Still open (no fix old enough, or no fix yet):");
    say();
    vulnTable(remaining).forEach((l) => say(l));
  }
  return finish(packageFilesChanged());
}

// ---------- upgrade ----------
function upgrade({ dryRun, noMajor }) {
  const before = cutoff();
  say(`## Dependency upgrade${noMajor ? " (without major versions)" : ""}`);
  say();
  say(
    `Policy: versions published before ${before.toISOString().slice(0, 10)} (${MIN_AGE_DAYS} days), unless they fix a vulnerability with a score of ${SECURITY_SCORE} or more.`,
  );
  say();
  const serious = new Set(
    auditVulnerabilities()
      .filter((v) => v.score >= SECURITY_SCORE)
      .map((v) => v.name),
  );
  const changes = [];
  const held = [];
  let usesRecent = false;

  for (const manifestPath of WORKSPACE_MANIFESTS) {
    const manifest = readJson(manifestPath);
    for (const field of ["dependencies", "devDependencies"]) {
      for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
        if (name.startsWith("@home-finance/")) continue;
        const parsed = parseSpec(spec);
        if (!parsed) {
          held.push(`\`${name}\` ${spec}: not a plain version range, left as is`);
          continue;
        }
        const allowRecent = serious.has(name);
        let candidates = allowedVersions(publishTimes(name), { allowRecent, before });
        const current = parseVersion(parsed.version);
        if (noMajor) candidates = candidates.filter((v) => parseVersion(v).major === current.major);
        const hold = HOLDS[name];
        if (hold) candidates = candidates.filter((v) => parseVersion(v).major < hold.belowMajor);
        const target = candidates.at(-1);
        if (!target || compareVersions(target, parsed.version) <= 0) continue;
        if (hold && allowedVersions(publishTimes(name), { allowRecent, before }).some((v) => parseVersion(v).major >= hold.belowMajor)) {
          held.push(`\`${name}\`: held below ${hold.belowMajor}.0.0 (${hold.reason})`);
        }
        if (allowRecent && new Date(publishTimes(name)[target]) > before) usesRecent = true;
        const major = parseVersion(target).major !== current.major;
        changes.push(`| \`${name}\` | ${manifestPath} | ${spec} | ${target} | ${major ? "major" : ""}${allowRecent ? " security" : ""} |`);
        manifest[field][name] = target;
      }
    }
    if (!dryRun) writeJson(manifestPath, manifest);
  }

  if (changes.length === 0) say("All direct dependencies are up to date under the policy. ✅");
  else {
    say("| Package | Manifest | From | To | Note |");
    say("|---|---|---|---|---|");
    changes.forEach((c) => say(c));
  }
  if (held.length > 0) {
    say();
    say("Held back:");
    held.forEach((h) => say(`- ${h}`));
  }
  say();
  if (dryRun) {
    say("_Dry run: nothing changed._");
    return finish(false);
  }
  // Refresh the lockfile, transitive dependencies included, from versions old enough. An exact pin
  // newer than the cut-off (a security fix, or one pinned by hand) cannot be resolved with --before,
  // so then only the changed ones move.
  const recent = usesRecent ? [] : recentPins(currentPins(), publishTimes, before);
  if (usesRecent || recent.length > 0) npm(["install"]);
  else {
    npm(["install", `--before=${before.toISOString()}`]);
    npm(["update", `--before=${before.toISOString()}`]);
  }
  if (usesRecent) say("Lockfile refreshed (a security fix newer than the cut-off is included).");
  else if (recent.length > 0) {
    say(
      `Lockfile refreshed for the changed dependencies only: transitive dependencies were not refreshed, because these pins are newer than the cut-off: ${recent.map((p) => `\`${p.name}\` ${p.version}`).join(", ")}.`,
    );
  } else say("Lockfile refreshed with transitive dependencies from versions old enough.");
  return finish(packageFilesChanged());
}

// ---------- main ----------
const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const [mode, ...flags] = process.argv.slice(2);
  const dryRun = flags.includes("--dry-run");
  if (!existsSync("package-lock.json")) throw new Error("Run from the repository root.");
  if (mode === "audit") audit({ dryRun });
  else if (mode === "upgrade") upgrade({ dryRun, noMajor: flags.includes("--no-major") });
  else {
    console.error("Usage: dependency-policy.mjs audit|upgrade [--dry-run] [--no-major]");
    process.exit(2);
  }
}
