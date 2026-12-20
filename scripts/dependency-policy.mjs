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
//   node scripts/dependency-policy.mjs issue   [--previous <file>] [--note <text>]
//                                                                     body of the "Upgrades held back" issue
//
// audit and upgrade write a Markdown report to automation-report.md (the pull request body), append
// it to the GitHub job summary, set the output "changed" (true when package files changed), and write
// every version they held back, with the reason, to automation-holds.json. issue reads that file and
// the issue's current body, writes the new body to automation-issue.md and prints what to do with the
// issue: create, update, unchanged, close or none (scripts/dependency-automation.sh does it).
// Never picks a version whose engines.node rejects the Node.js version in .nvmrc, or whose peer
// dependencies reject the version another direct dependency ends up on; keeps GROUPS on one major.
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
// Packages kept on one major version together, with the reason. Peer dependencies keep most families
// together by themselves; a group is for packages that do not declare that peer.
export const GROUPS = [
  {
    names: ["@capacitor/cli", "@capacitor/core", "@capacitor/android"],
    reason: "Capacitor's CLI, core and Android platform are released together, and the CLI declares no peer on the core",
  },
];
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

const major = (version) => parseVersion(version).major;

// Whether a range accepts a stable version: true, false, or null when the range is beyond this
// minimal check. Knows "1.2.3", "=", ">=", ">", "<", "<=", "^", "~", partial versions ("14", "1.2",
// "1.x"), "*", hyphen ranges ("1.0.0 - 2.0.0"), sets joined by spaces (all must hold) and "||" (any
// may hold). A prerelease in the range is ignored (">=9.0.0-0" counts as ">=9.0.0").
export function satisfies(version, range) {
  const v = parseVersion(version);
  if (!v) return null;
  const tuple = [v.major, v.minor, v.patch];
  const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  const partial = (text) => {
    const m = /^v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.exec(text);
    if (!m) return undefined;
    const parts = [m[1], m[2], m[3]].map((x) => (x === undefined || /^[xX*]$/.test(x) ? null : +x));
    // Everything after a wildcard is a wildcard too ("1.x.3" is "1.x").
    const first = parts.indexOf(null);
    return first === -1 ? parts : parts.map((x, i) => (i < first ? x : null));
  };
  const fill = ([a, b, c]) => [a ?? 0, b ?? 0, c ?? 0];
  // The version after the last given part: [1, null, null] → [2, 0, 0], [1, 2, null] → [1, 3, 0].
  const bump = ([a, b, c]) => (b === null ? [a + 1, 0, 0] : c === null ? [a, b + 1, 0] : [a, b, c + 1]);
  const test = (op, text) => {
    const p = partial(text);
    if (p === undefined) return null;
    const [a, b, c] = p;
    if (a === null) return op === "<" || op === ">" ? false : true;
    const full = c !== null;
    switch (op) {
      case "":
      case "=":
        return cmp(tuple, fill(p)) >= 0 && (full ? cmp(tuple, fill(p)) === 0 : cmp(tuple, bump(p)) < 0);
      case ">=":
        return cmp(tuple, fill(p)) >= 0;
      case ">":
        return full ? cmp(tuple, p) > 0 : cmp(tuple, bump(p)) >= 0;
      case "<":
        return cmp(tuple, fill(p)) < 0;
      case "<=":
        return full ? cmp(tuple, p) <= 0 : cmp(tuple, bump(p)) < 0;
      case "~":
      case "~>":
        return cmp(tuple, fill(p)) >= 0 && cmp(tuple, b === null ? [a + 1, 0, 0] : [a, b + 1, 0]) < 0;
      case "^": {
        const upper = a > 0 || b === null ? [a + 1, 0, 0] : b > 0 || c === null ? [0, b + 1, 0] : [0, 0, c + 1];
        return cmp(tuple, fill(p)) >= 0 && cmp(tuple, upper) < 0;
      }
    }
    return null;
  };
  const set = (text) => {
    const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(text);
    const tokens = hyphen
      ? [`>=${hyphen[1]}`, `<=${hyphen[2]}`]
      : text
          .replace(/(<=|>=|<|>|=|\^|~>?)\s+/g, "$1")
          .split(/\s+/)
          .filter(Boolean);
    if (tokens.length === 0) return true;
    let result = true;
    for (const token of tokens) {
      const [, op, rest] = /^(<=|>=|<|>|=|\^|~>?)?(.*)$/.exec(token);
      const r = test(op ?? "", rest);
      if (r === null) return null;
      result &&= r;
    }
    return result;
  };
  const results = String(range)
    .trim()
    .split("||")
    .map((part) => set(part.trim()));
  if (results.includes(true)) return true;
  return results.includes(null) ? null : false;
}

// Chooses the version of each direct dependency. deps: [{ name, current, candidates }], candidates
// being the allowed versions newer than current (age, manual holds and --no-major already applied),
// ascending. infoOf(name, version) → { engines, peerDependencies }. Starts at the newest candidate
// whose engines.node accepts `node`, then lowers versions until every peer dependency on another
// direct dependency accepts the version that one ends up on and every group shares one major: a
// dependent goes down first; when it cannot (it is at its current version), the dependency it needs
// goes down. Versions only go down, so this ends. Never below the current version: a conflict left
// there was there before the run, and npm install reports it.
// Returns { targets: Map name → version, holds: [{ name, current, held, kind, reason }] }, held being
// the newest candidate not taken.
export function planUpgrades(deps, { infoOf, node, groups = [] }) {
  const byName = new Map(deps.map((d) => [d.name, d]));
  const chosen = new Map();
  const holds = new Map();
  const hold = (name, kind, reason) => {
    const d = byName.get(name);
    const h = holds.get(name) ?? { name, current: d.current, held: d.candidates.at(-1), kinds: [], reasons: [] };
    if (!h.reasons.includes(reason)) h.reasons.push(reason);
    if (!h.kinds.includes(kind)) h.kinds.push(kind);
    holds.set(name, h);
  };
  const engines = (name, version) => infoOf(name, version).engines?.node;
  const enginesOk = (name, version) => {
    const range = engines(name, version);
    return range === undefined || satisfies(node, range) !== false;
  };
  const peer = (name, version, other) => infoOf(name, version).peerDependencies?.[other];
  // Versions a dependency may take, newest first: candidates, then the current version.
  const ladder = (name) => [...byName.get(name).candidates].reverse().concat(byName.get(name).current);
  const lower = (name, accept, kind, reason) => {
    const versions = ladder(name);
    const from = versions.indexOf(chosen.get(name));
    for (const version of versions.slice(from + 1)) {
      if (version !== byName.get(name).current && !enginesOk(name, version)) continue;
      if (!accept(version)) continue;
      chosen.set(name, version);
      hold(name, kind, reason);
      return true;
    }
    return false;
  };

  for (const d of deps) {
    const newest = d.candidates.at(-1);
    const target = ladder(d.name).find((v) => v === d.current || enginesOk(d.name, v));
    chosen.set(d.name, target);
    if (newest && target !== newest) hold(d.name, "engines", `needs Node.js ${engines(d.name, newest)}, the project runs ${node} (.nvmrc)`);
  }

  for (let changed = true; changed;) {
    changed = false;
    for (const group of groups) {
      const members = group.names.filter((n) => chosen.has(n));
      if (members.length < 2) continue;
      const lowest = members.reduce((a, b) => (major(chosen.get(b)) < major(chosen.get(a)) ? b : a));
      const keep = major(chosen.get(lowest));
      for (const name of members.filter((n) => major(chosen.get(n)) > keep)) {
        const reason = `kept on major ${keep} with ${lowest} ${chosen.get(lowest)}: ${group.reason}`;
        if (lower(name, (v) => major(v) <= keep, "group", reason)) changed = true;
      }
    }
    peers: for (const name of chosen.keys()) {
      for (const [other, range] of Object.entries(infoOf(name, chosen.get(name)).peerDependencies ?? {})) {
        if (other === name || !chosen.has(other) || satisfies(chosen.get(other), range) !== false) continue;
        const version = chosen.get(name);
        const fitsOther = (v) => {
          const r = peer(name, v, other);
          return r === undefined || satisfies(chosen.get(other), r) !== false;
        };
        const moved =
          lower(name, fitsOther, "peer", `${version} needs ${other} ${range}, and ${other} stays at ${chosen.get(other)}`) ||
          lower(other, (v) => satisfies(v, range) !== false, "peer", `${name} ${chosen.get(name)} accepts only ${range}`);
        // The other peers belong to the version just left: check again from the start.
        if (moved) {
          changed = true;
          break peers;
        }
      }
    }
  }
  return {
    targets: chosen,
    holds: [...holds.values()].map(({ kinds, reasons, ...h }) => ({ ...h, kind: kinds.join(", "), reason: reasons.join("; ") })),
  };
}

// One entry per package: the newest held version and every reason.
export function mergeHolds(holds) {
  const byName = new Map();
  for (const h of holds) {
    const seen = byName.get(h.name);
    if (!seen) byName.set(h.name, { ...h });
    else {
      if (compareVersions(h.held, seen.held) > 0) seen.held = h.held;
      seen.kind = [...new Set([...seen.kind.split(", "), ...h.kind.split(", ")])].join(", ");
      seen.reason = [seen.reason, h.reason].join("; ");
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- issue "Upgrades held back" ----------
const SECTIONS = { upgrade: "Dependency upgrade", audit: "Security audit" };
const cell = (text) => String(text).replace(/\|/g, "\\|");
export function holdsTable(holds, { since = false } = {}) {
  return [
    `| Package | Current | Held back | Reason |${since ? " Since |" : ""}`,
    `|---|---|---|---|${since ? "---|" : ""}`,
    ...holds.map((h) => `| \`${h.name}\` | ${h.current} | ${h.held} | ${cell(h.reason)} |${since ? ` ${h.since} |` : ""}`),
  ];
}
// The issue keeps its state (holds per mode, with the day each was first seen) in an HTML comment.
export function readIssueState(body) {
  const m = /<!-- dependency-holds (\{.*?\}) -->/s.exec(body ?? "");
  try {
    return m ? JSON.parse(m[1]) : {};
  } catch {
    return {};
  }
}
function renderIssue(state) {
  const out = [
    "The scheduled dependency automation is holding these versions back. It updates this issue on each run and closes it when nothing is held back any more.",
    "",
    'Manual holds are lifted in `HOLDS` in `scripts/dependency-policy.mjs`; the others go away when the reason does (a newer Node.js in `.nvmrc`, a dependency that accepts the newer version). See `docs/workflows.md`, "Dependency policy".',
  ];
  for (const [mode, title] of Object.entries(SECTIONS)) {
    const section = state[mode];
    if (!section) continue;
    out.push("", `### ${title}`, "");
    if (section.note) out.push(`> [!WARNING]`, `> ${section.note}`, "");
    if (section.holds.length > 0) out.push(...holdsTable(section.holds, { since: true }));
    else out.push("Nothing held back.");
  }
  // ">" and "<" escaped, so the JSON can never end the comment.
  out.push("", `<!-- dependency-holds ${JSON.stringify(state).replace(/>/g, "\\u003e").replace(/</g, "\\u003c")} -->`);
  return out.join("\n") + "\n";
}
// What to do with the issue after a run in `mode` that held `holds` back (note: e.g. a fallback).
// previousBody is null when no issue is open. Returns { action, body }, action being create, update,
// unchanged, close or none. The body changes only when a hold, its versions or the note change, so
// the owner is not notified on every run.
export function issueUpdate(previousBody, { mode, holds, note = "", today }) {
  const state = readIssueState(previousBody);
  const before = state[mode]?.holds ?? [];
  const keep = Object.fromEntries(
    Object.keys(SECTIONS)
      .filter((m) => state[m])
      .map((m) => [m, state[m]]),
  );
  if (holds.length === 0 && !note) delete keep[mode];
  else {
    keep[mode] = {
      note,
      holds: holds.map(({ name, current, held, reason }) => ({ name, current, held, reason, since: before.find((b) => b.name === name)?.since ?? today })),
    };
  }
  const open = Object.keys(keep).length > 0;
  const body = renderIssue(keep);
  const normalize = (text) => String(text).replace(/\r\n/g, "\n").trim();
  if (previousBody === null) return { action: open ? "create" : "none", body };
  if (!open) return { action: "close", body };
  return { action: normalize(previousBody) === normalize(body) ? "unchanged" : "update", body };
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

// engines and peerDependencies of one version: from an installed copy when it is that version,
// else from the registry. npm prints nothing for a missing field, and npm 12 wraps the result in a list.
const infoCache = new Map();
const INSTALL_DIRS = ["node_modules", "app/node_modules", "packages/rules/node_modules"];
function packageInfo(name, version) {
  const key = `${name}@${version}`;
  if (!infoCache.has(key)) {
    const installed = INSTALL_DIRS.map((dir) => `${dir}/${name}/package.json`)
      .filter((path) => existsSync(path))
      .map(readJson)
      .find((manifest) => manifest.version === version);
    const field = (name_) => {
      const result = npm(["view", key, name_, "--json"], { json: true });
      const value = Array.isArray(result) ? result[0] : result;
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    };
    infoCache.set(
      key,
      installed
        ? { engines: installed.engines ?? {}, peerDependencies: installed.peerDependencies ?? {} }
        : { engines: field("engines"), peerDependencies: field("peerDependencies") },
    );
  }
  return infoCache.get(key);
}
// The Node.js version the project runs, from .nvmrc.
const nodeVersion = () => readFileSync(".nvmrc", "utf8").trim().replace(/^v/, "");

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
export function sameMajorFix(times, current, options) {
  return sameMajorCandidates(times, current, options).at(-1) ?? null;
}
// Allowed versions in the same major as `current` and newer than it, ascending.
export function sameMajorCandidates(times, current, { allowRecent, before }) {
  return allowedVersions(times, { allowRecent, before }).filter((v) => major(v) === major(current) && compareVersions(v, current) > 0);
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
// Each direct dependency pinned to a plain version once: { name, current }, current being the highest
// pin when the workspaces differ, so that no workspace goes down.
function pinnedDependencies() {
  const byName = new Map();
  for (const { name, spec } of directDependencies()) {
    const version = parseSpec(spec)?.version;
    if (version && (!byName.has(name) || compareVersions(version, byName.get(name)) > 0)) byName.set(name, version);
  }
  return [...byName].map(([name, current]) => ({ name, current }));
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
function finish(changed, { mode, noMajor = false, holds }) {
  if (holds.length > 0) {
    say();
    say("### Held back");
    say();
    holdsTable(holds).forEach((l) => say(l));
  }
  const report = lines.join("\n") + "\n";
  writeFileSync("automation-report.md", report);
  writeJson("automation-holds.json", { mode, noMajor, holds });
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
  const done = { mode: "audit", holds: [] };
  if (found.length === 0) {
    say("No known vulnerabilities. ✅");
    return finish(false, done);
  }
  say(`### Found`);
  say();
  vulnTable(found).forEach((l) => say(l));
  say();
  if (dryRun) {
    say("_Dry run: nothing changed._");
    return finish(false, done);
  }

  // 1. Fixes within the allowed ranges, from versions old enough.
  npm(["audit", "fix", `--before=${before.toISOString()}`], { allowFailure: true });
  // 2. Serious ones: any fix within the allowed ranges, however recent.
  if (auditVulnerabilities().some((v) => v.score >= SECURITY_SCORE)) npm(["audit", "fix"], { allowFailure: true });
  // 3. Direct dependencies are pinned exactly, so npm audit fix leaves them: pin each vulnerable one
  //    to the newest allowed version of its major (any recent one for a serious vulnerability) that
  //    the Node.js version and the other direct dependencies accept (planUpgrades).
  const pinned = [];
  const directVulns = auditVulnerabilities().filter((x) => x.isDirect);
  const deps = pinnedDependencies().map(({ name, current }) => {
    const v = directVulns.find((x) => x.name === name);
    return { name, current, candidates: v ? sameMajorCandidates(publishTimes(name), current, { allowRecent: v.score >= SECURITY_SCORE, before }) : [] };
  });
  const plan = planUpgrades(deps, { infoOf: packageInfo, node: nodeVersion(), groups: GROUPS });
  done.holds = mergeHolds(plan.holds);
  for (const dep of directDependencies()) {
    const current = parseSpec(dep.spec)?.version;
    const target = plan.targets.get(dep.name);
    if (!current || !target || compareVersions(target, current) <= 0) continue;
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
  return finish(packageFilesChanged(), done);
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
  const manualHolds = [];
  const deps = pinnedDependencies().map(({ name, current }) => {
    let candidates = allowedVersions(publishTimes(name), { allowRecent: serious.has(name), before }).filter((v) => compareVersions(v, current) > 0);
    const hold = HOLDS[name];
    if (hold) {
      const above = candidates.filter((v) => major(v) >= hold.belowMajor);
      if (above.length > 0)
        manualHolds.push({ name, current, held: above.at(-1), kind: "manual", reason: `held below ${hold.belowMajor}.0.0: ${hold.reason}` });
      candidates = candidates.filter((v) => major(v) < hold.belowMajor);
    }
    if (noMajor) candidates = candidates.filter((v) => major(v) === major(current));
    return { name, current, candidates };
  });
  const plan = planUpgrades(deps, { infoOf: packageInfo, node: nodeVersion(), groups: GROUPS });
  const holds = mergeHolds([...manualHolds, ...plan.holds]);
  const changes = [];
  const notPlain = [];
  let usesRecent = false;

  for (const manifestPath of WORKSPACE_MANIFESTS) {
    const manifest = readJson(manifestPath);
    for (const field of ["dependencies", "devDependencies"]) {
      for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
        if (name.startsWith("@home-finance/")) continue;
        const parsed = parseSpec(spec);
        if (!parsed) {
          notPlain.push(`\`${name}\` ${spec}: not a plain version range, left as is`);
          continue;
        }
        const target = plan.targets.get(name);
        if (!target || compareVersions(target, parsed.version) <= 0) continue;
        const allowRecent = serious.has(name);
        if (allowRecent && new Date(publishTimes(name)[target]) > before) usesRecent = true;
        const isMajor = major(target) !== major(parsed.version);
        changes.push(`| \`${name}\` | ${manifestPath} | ${spec} | ${target} | ${isMajor ? "major" : ""}${allowRecent ? " security" : ""} |`);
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
  if (notPlain.length > 0) {
    say();
    notPlain.forEach((h) => say(`- ${h}`));
  }
  say();
  const done = { mode: "upgrade", noMajor, holds };
  if (dryRun) {
    say("_Dry run: nothing changed._");
    return finish(false, done);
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
  return finish(packageFilesChanged(), done);
}

// ---------- main ----------
const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const [mode, ...flags] = process.argv.slice(2);
  const dryRun = flags.includes("--dry-run");
  if (!existsSync("package-lock.json")) throw new Error("Run from the repository root.");
  const option = (flag) => (flags.includes(flag) ? flags[flags.indexOf(flag) + 1] : undefined);
  if (mode === "audit") audit({ dryRun });
  else if (mode === "upgrade") upgrade({ dryRun, noMajor: flags.includes("--no-major") });
  else if (mode === "issue") {
    const { mode: runMode, holds } = readJson("automation-holds.json");
    const previous = option("--previous");
    const { action, body } = issueUpdate(previous ? readFileSync(previous, "utf8") : null, {
      mode: runMode,
      holds,
      note: option("--note") ?? "",
      today: new Date().toISOString().slice(0, 10),
    });
    writeFileSync("automation-issue.md", body);
    console.log(action);
  } else {
    console.error("Usage: dependency-policy.mjs audit|upgrade [--dry-run] [--no-major] | issue [--previous <file>] [--note <text>]");
    process.exit(2);
  }
}
