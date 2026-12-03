// covers: SCN-DEP-POLICY
import { describe, expect, it } from "vitest";
// @ts-expect-error The script is plain JavaScript without type declarations.
import { MIN_AGE_DAYS, allowedVersions, compareVersions, cutoff, parseSpec, parseVersion } from "../../scripts/dependency-policy.mjs";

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
    const now = Date.parse("2026-12-03T00:00:00Z");
    const before = cutoff(now);
    expect(MIN_AGE_DAYS).toBe(14);
    expect(before.toISOString()).toBe("2026-11-19T00:00:00.000Z");
    const times = {
      created: "2020-01-01T00:00:00Z",
      modified: "2026-12-01T00:00:00Z",
      "1.0.0": "2026-10-01T00:00:00Z",
      "1.1.0": "2026-11-18T00:00:00Z",
      "1.2.0": "2026-11-25T00:00:00Z",
      "2.0.0-beta.1": "2026-11-01T00:00:00Z",
    };
    expect(allowedVersions(times, { allowRecent: false, before })).toEqual(["1.0.0", "1.1.0"]);
    expect(allowedVersions(times, { allowRecent: true, before })).toEqual(["1.0.0", "1.1.0", "1.2.0"]);
  });
});
