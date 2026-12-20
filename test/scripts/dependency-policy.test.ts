// covers: SCN-DEP-POLICY
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error The script is plain JavaScript without type declarations.
import {
  GROUPS,
  MIN_AGE_DAYS,
  allowedVersions,
  compareVersions,
  cutoff,
  issueUpdate,
  mergeHolds,
  parseSpec,
  parseVersion,
  planUpgrades,
  readIssueState,
  recentPins,
  sameMajorFix,
  satisfies,
} from "../../scripts/dependency-policy.mjs";

const root = new URL("../../", import.meta.url);
const readJson = (path: string) => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const now = Date.parse("2026-12-03T00:00:00Z");
const times = {
  created: "2020-01-01T00:00:00Z",
  modified: "2026-12-01T00:00:00Z",
  "1.0.0": "2026-10-01T00:00:00Z",
  "1.1.0": "2026-11-18T00:00:00Z",
  "1.2.0": "2026-11-25T00:00:00Z",
  "2.0.0-beta.1": "2026-11-01T00:00:00Z",
  "2.0.0": "2026-11-02T00:00:00Z",
};

describe("dependency policy", () => {
  it("parses versions and ranges it can upgrade", () => {
    expect(parseVersion("1.2.3")).toEqual({ major: 1, minor: 2, patch: 3, pre: null });
    expect(parseVersion("1.2.3-rc.1")?.pre).toBe("rc.1");
    expect(parseSpec("~8.6.3")).toEqual({ prefix: "~", version: "8.6.3" });
    expect(parseSpec("^22.19.1")).toEqual({ prefix: "^", version: "22.19.1" });
    expect(parseSpec("8.6.3")).toEqual({ prefix: "", version: "8.6.3" });
    expect(parseSpec(">=1.0.0")).toBeNull();
    expect(parseSpec("0.0.0-workspace")).toBeNull();
  });

  it("compares versions numerically", () => {
    expect(["1.10.0", "1.2.0", "1.9.9", "2.0.0"].sort(compareVersions)).toEqual(["1.2.0", "1.9.9", "1.10.0", "2.0.0"]);
  });

  it("allows only stable versions older than the cut-off, unless a security fix may be recent", () => {
    const before = cutoff(now);
    expect(MIN_AGE_DAYS).toBe(14);
    expect(before.toISOString()).toBe("2026-11-19T00:00:00.000Z");
    expect(allowedVersions(times, { allowRecent: false, before })).toEqual(["1.0.0", "1.1.0", "2.0.0"]);
    expect(allowedVersions(times, { allowRecent: true, before })).toEqual(["1.0.0", "1.1.0", "1.2.0", "2.0.0"]);
  });

  it("fixes an exactly pinned direct dependency within its major", () => {
    const before = cutoff(now);
    expect(sameMajorFix(times, "1.0.0", { allowRecent: false, before })).toBe("1.1.0");
    expect(sameMajorFix(times, "1.0.0", { allowRecent: true, before })).toBe("1.2.0");
    expect(sameMajorFix(times, "1.1.0", { allowRecent: false, before })).toBeNull();
    expect(sameMajorFix(times, "2.0.0", { allowRecent: true, before })).toBeNull();
  });

  it("finds exact pins too recent for a lockfile refresh with --before", () => {
    const before = cutoff(now);
    const pins = [
      { name: "a", version: "1.1.0" },
      { name: "a", version: "1.2.0" },
      { name: "a", version: "9.9.9" },
    ];
    expect(recentPins(pins, () => times, before)).toEqual([{ name: "a", version: "1.2.0" }]);
  });
});

// Made-up registry: engines and peerDependencies per "name@version".
type Info = { engines?: Record<string, string>; peerDependencies?: Record<string, string> };
const registry = (entries: Record<string, Info>) => {
  const asked: string[] = [];
  const infoOf = (name: string, version: string) => {
    asked.push(`${name}@${version}`);
    return entries[`${name}@${version}`] ?? {};
  };
  return { infoOf, asked };
};
type Hold = { name: string; held: string; kind: string; reason: string };
const holdOf = (holds: Hold[], name: string) => holds.find((h) => h.name === name);

describe("version ranges", () => {
  it("checks the ranges packages use for engines and peers", () => {
    const cases: [string, string, boolean][] = [
      ["22.23.3", ">=24.0.0", false],
      ["24.1.0", ">=24.0.0", true],
      ["22.23.3", "^20.19.0 || >=22.12.0", true],
      ["21.0.0", "^20.19.0 || >=22.12.0", false],
      ["22.23.3", ">=18 <23", true],
      ["23.0.0", ">=18 <23", false],
      ["22.23.3", ">= 18", true],
      ["8.6.3", ">=9.0.0", false],
      ["9.0.0", ">=9.0.0-0", true],
      ["8.6.3", "^8.0.0", true],
      ["9.0.0", "^8.0.0", false],
      ["0.2.5", "^0.2.3", true],
      ["0.3.0", "^0.2.3", false],
      ["1.2.9", "~1.2.3", true],
      ["1.3.0", "~1.2.3", false],
      ["3.5.47", "^3.2.25 || ^3.6.0-rc.15", true],
      ["8.4.1", "^5.0.0 || ^6.0.0 || ^7.0.0 || ^8.0.0", true],
      ["22.1.0", "22", true],
      ["22.1.0", "22.x", true],
      ["23.0.0", "22.x", false],
      ["1.5.0", "1.0.0 - 2.0.0", true],
      ["2.0.1", "1.0.0 - 2.0.0", false],
      ["14.0.0", ">13", true],
      ["13.9.0", ">13", false],
      ["13.9.0", "<=13", true],
      ["14.0.0", "<=13", false],
      ["5.0.0", "*", true],
      ["5.0.0", "", true],
      ["5.0.0", "5.0.0", true],
      ["5.0.1", "5.0.0", false],
    ];
    for (const [version, range, expected] of cases) expect(satisfies(version, range), `${version} ${range}`).toBe(expected);
  });

  it("answers null for a range beyond the minimal check, which never blocks a version", () => {
    expect(satisfies("1.0.0", "latest")).toBeNull();
    expect(satisfies("1.0.0", "latest || >=2.0.0")).toBeNull();
    expect(satisfies("1.0.0", "latest || >=1.0.0")).toBe(true);
  });
});

// covers: SCN-DEP-POLICY
describe("safe holds", () => {
  const node = "22.23.3";

  it("takes the newest version whose engines accept the Node.js version, walking from the top", () => {
    const { infoOf, asked } = registry({
      "tool@3.1.0": { engines: { node: ">=24.0.0" } },
      "tool@3.0.0": { engines: { node: ">=24" } },
      "tool@2.5.0": { engines: { node: "^20.19.0 || >=22.12.0" } },
    });
    const { targets, holds } = planUpgrades([{ name: "tool", current: "2.0.0", candidates: ["2.4.0", "2.5.0", "3.0.0", "3.1.0"] }], { infoOf, node });
    expect(targets.get("tool")).toBe("2.5.0");
    expect(holds).toEqual([
      { name: "tool", current: "2.0.0", held: "3.1.0", kind: "engines", reason: "needs Node.js >=24.0.0, the project runs 22.23.3 (.nvmrc)" },
    ]);
    expect(asked).not.toContain("tool@2.4.0");
  });

  it("stays at the current version when no newer one fits, and holds nothing when engines are missing", () => {
    const { infoOf } = registry({ "tool@3.0.0": { engines: { node: ">=24" } } });
    const plan = planUpgrades(
      [
        { name: "tool", current: "2.0.0", candidates: ["3.0.0"] },
        { name: "free", current: "1.0.0", candidates: ["1.1.0"] },
        { name: "same", current: "1.0.0", candidates: [] },
      ],
      { infoOf, node },
    );
    expect(Object.fromEntries(plan.targets)).toEqual({ tool: "2.0.0", free: "1.1.0", same: "1.0.0" });
    expect(plan.holds.map((h: Hold) => h.name)).toEqual(["tool"]);
  });

  it("lowers a dependent whose peer the other dependency does not reach", () => {
    const { infoOf } = registry({
      "core@9.0.0": { engines: { node: ">=24" } },
      "plugin@9.0.0": { peerDependencies: { core: ">=9.0.0" } },
      "plugin@8.2.0": { peerDependencies: { core: "^8.0.0" } },
    });
    const { targets, holds } = planUpgrades(
      [
        { name: "core", current: "8.6.3", candidates: ["9.0.0"] },
        { name: "plugin", current: "8.1.0", candidates: ["8.2.0", "9.0.0"] },
      ],
      { infoOf, node },
    );
    expect(targets.get("core")).toBe("8.6.3");
    expect(targets.get("plugin")).toBe("8.2.0");
    expect(holdOf(holds, "plugin")).toEqual({
      name: "plugin",
      current: "8.1.0",
      held: "9.0.0",
      kind: "peer",
      reason: "9.0.0 needs core >=9.0.0, and core stays at 8.6.3",
    });
  });

  it("lowers the dependency instead when the dependent cannot go down", () => {
    const { infoOf } = registry({ "plugin@6.1.1": { peerDependencies: { bundler: "^7.0.0 || ^8.0.0" } } });
    const { targets, holds } = planUpgrades(
      [
        { name: "bundler", current: "8.4.1", candidates: ["8.5.0", "9.0.0"] },
        { name: "plugin", current: "6.1.1", candidates: [] },
      ],
      { infoOf, node },
    );
    expect(targets.get("bundler")).toBe("8.5.0");
    expect(holdOf(holds, "bundler")?.reason).toBe("plugin 6.1.1 accepts only ^7.0.0 || ^8.0.0");
  });

  it("keeps a group on one major, which then holds the dependents back through their peers", () => {
    const { infoOf } = registry({
      "@capacitor/cli@9.1.0": { engines: { node: ">=24.0.0" } },
      "@capacitor/cli@9.0.0": { engines: { node: ">=24.0.0" } },
      "@capacitor/app@9.0.2": { peerDependencies: { "@capacitor/core": ">=9.0.0" } },
      "@capacitor/app@8.1.3": { peerDependencies: { "@capacitor/core": ">=8.0.0" } },
    });
    const { targets, holds } = planUpgrades(
      [
        { name: "@capacitor/cli", current: "8.6.3", candidates: ["8.6.4", "9.0.0", "9.1.0"] },
        { name: "@capacitor/core", current: "8.6.3", candidates: ["8.6.4", "9.0.0", "9.1.0"] },
        { name: "@capacitor/android", current: "8.6.3", candidates: ["8.6.4", "9.0.0", "9.1.0"] },
        { name: "@capacitor/app", current: "8.1.2", candidates: ["8.1.3", "9.0.2"] },
      ],
      { infoOf, node, groups: GROUPS },
    );
    expect(Object.fromEntries(targets)).toEqual({
      "@capacitor/cli": "8.6.4",
      "@capacitor/core": "8.6.4",
      "@capacitor/android": "8.6.4",
      "@capacitor/app": "8.1.3",
    });
    expect(holds.map((h: Hold) => [h.name, h.held, h.kind])).toEqual([
      ["@capacitor/cli", "9.1.0", "engines"],
      ["@capacitor/core", "9.1.0", "group"],
      ["@capacitor/android", "9.1.0", "group"],
      ["@capacitor/app", "9.0.2", "peer"],
    ]);
    expect(holdOf(holds, "@capacitor/core")?.reason).toMatch(/^kept on major 8 with @capacitor\/cli 8\.6\.4: /);
  });

  it("merges the holds of one package into one entry with every reason", () => {
    expect(
      mergeHolds([
        { name: "b", current: "1.0.0", held: "2.0.0", kind: "manual", reason: "one" },
        { name: "a", current: "1.0.0", held: "1.5.0", kind: "peer", reason: "x" },
        { name: "b", current: "1.0.0", held: "1.9.0", kind: "engines", reason: "two" },
      ]),
    ).toEqual([
      { name: "a", current: "1.0.0", held: "1.5.0", kind: "peer", reason: "x" },
      { name: "b", current: "1.0.0", held: "2.0.0", kind: "manual, engines", reason: "one; two" },
    ]);
  });
});

// covers: SCN-DEP-POLICY
describe('issue "Upgrades held back"', () => {
  const tsHold = { name: "typescript", current: "6.0.3", held: "7.0.2", kind: "manual", reason: "held below 7.0.0: vue-tsc" };
  const cliHold = { name: "@capacitor/cli", current: "8.6.3", held: "9.1.0", kind: "engines", reason: "needs Node.js ^20.19.0 || >=24.0.0" };

  it("is created with a table of the holds and the day each was first seen", () => {
    const { action, body } = issueUpdate(null, { mode: "upgrade", holds: [cliHold, tsHold], today: "2026-12-19" });
    expect(action).toBe("create");
    expect(body).toContain("### Dependency upgrade");
    expect(body).toContain("| Package | Current | Held back | Reason | Since |");
    expect(body).toContain("| `@capacitor/cli` | 8.6.3 | 9.1.0 | needs Node.js ^20.19.0 \\|\\| >=24.0.0 | 2026-12-19 |");
    expect(body).not.toContain("### Security audit");
    // The state comment survives a round trip and cannot be closed early by a ">" in a reason.
    expect(body.match(/-->/g)).toHaveLength(1);
    expect(readIssueState(body).upgrade.holds[0]).toMatchObject({ name: "@capacitor/cli", since: "2026-12-19" });
  });

  it("is left alone while the holds stay the same, and keeps the first day when a hold changes", () => {
    const first = issueUpdate(null, { mode: "upgrade", holds: [cliHold, tsHold], today: "2026-12-19" }).body;
    expect(issueUpdate(first.replace(/\n/g, "\r\n"), { mode: "upgrade", holds: [cliHold, tsHold], today: "2026-12-20" }).action).toBe("unchanged");
    const later = issueUpdate(first, { mode: "upgrade", holds: [{ ...cliHold, held: "9.2.0" }, tsHold], today: "2026-12-21" });
    expect(later.action).toBe("update");
    expect(later.body).toContain("| `@capacitor/cli` | 8.6.3 | 9.2.0 |");
    expect(later.body).toContain("2026-12-19");
    expect(later.body).not.toContain("2026-12-21");
  });

  it("keeps the other mode's section, shows a fallback note, and closes when nothing is held back", () => {
    const upgradeBody = issueUpdate(null, { mode: "upgrade", holds: [tsHold], today: "2026-12-19" }).body;
    const withAudit = issueUpdate(upgradeBody, { mode: "audit", holds: [cliHold], today: "2026-12-20" });
    expect(withAudit.action).toBe("update");
    expect(withAudit.body).toContain("### Dependency upgrade");
    expect(withAudit.body).toContain("### Security audit");
    expect(issueUpdate(withAudit.body, { mode: "audit", holds: [], today: "2026-12-20" }).body).not.toContain("### Security audit");

    const fallback = issueUpdate(upgradeBody, { mode: "upgrade", holds: [], note: "The last run fell back.", today: "2026-12-20" });
    expect(fallback.action).toBe("update");
    expect(fallback.body).toContain("> The last run fell back.");
    expect(fallback.body).toContain("Nothing held back.");

    expect(issueUpdate(upgradeBody, { mode: "upgrade", holds: [], today: "2026-12-20" }).action).toBe("close");
    expect(issueUpdate(null, { mode: "audit", holds: [], today: "2026-12-20" }).action).toBe("none");
  });
});

// covers: SCN-DEP-POLICY
describe("holds file", () => {
  it("hands the holds of a run to the issue command, which says what to do with the issue", () => {
    const dir = mkdtempSync(join(tmpdir(), "dependency-holds-"));
    const script = fileURLToPath(new URL("scripts/dependency-policy.mjs", root));
    const run = (...args: string[]) => execFileSync("node", [script, "issue", ...args], { cwd: dir, encoding: "utf8" }).trim();
    writeFileSync(join(dir, "package-lock.json"), "{}");
    const hold = { name: "typescript", current: "6.0.3", held: "7.0.2", kind: "manual", reason: "held below 7.0.0" };
    writeFileSync(join(dir, "automation-holds.json"), JSON.stringify({ mode: "upgrade", noMajor: false, holds: [hold] }));

    expect(run()).toBe("create");
    const body = readFileSync(join(dir, "automation-issue.md"), "utf8");
    expect(body).toContain("| `typescript` | 6.0.3 | 7.0.2 | held below 7.0.0 |");
    writeFileSync(join(dir, "previous.md"), body);
    expect(run("--previous", "previous.md")).toBe("unchanged");
    expect(run("--previous", "previous.md", "--note", "Fell back.")).toBe("update");
    expect(readFileSync(join(dir, "automation-issue.md"), "utf8")).toContain("> Fell back.");

    writeFileSync(join(dir, "automation-holds.json"), JSON.stringify({ mode: "upgrade", noMajor: false, holds: [] }));
    expect(run("--previous", "previous.md")).toBe("close");
  });
});

describe("pinned versions", () => {
  const manifests = ["package.json", "app/package.json", "packages/rules/package.json"];

  it("pins every dependency to an exact version", () => {
    for (const path of manifests) {
      const manifest = readJson(path);
      for (const field of ["dependencies", "devDependencies", "overrides"]) {
        for (const [name, spec] of Object.entries<string>(manifest[field] ?? {})) {
          expect(parseSpec(spec), `${path} ${field} ${name} ${spec}`).toEqual({ prefix: "", version: spec });
        }
      }
    }
  });

  it("keeps future installs exact and pins one Node.js version", () => {
    const npmrc = readFileSync(new URL(".npmrc", root), "utf8").split("\n");
    expect(npmrc).toContain("save-exact=true");
    expect(npmrc).toContain("engine-strict=true");
    const node = readFileSync(new URL(".nvmrc", root), "utf8").trim();
    expect(parseVersion(node)?.pre).toBeNull();
    expect(readJson("package.json").engines.node).toBe(node);
    // @types/node follows the Node.js major in use.
    expect(parseVersion(readJson("package.json").devDependencies["@types/node"])?.major).toBe(parseVersion(node)?.major);
  });
});
