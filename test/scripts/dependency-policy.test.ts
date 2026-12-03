// covers: SCN-DEP-POLICY
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error The script is plain JavaScript without type declarations.
import { MIN_AGE_DAYS, allowedVersions, compareVersions, cutoff, parseSpec, parseVersion, recentPins, sameMajorFix } from "../../scripts/dependency-policy.mjs";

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
