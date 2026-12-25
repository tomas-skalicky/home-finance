// The script Claude Code runs at the start of a session, in a throwaway repository.
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve(import.meta.dirname, "../../scripts/session-start.sh");

describe("session-start.sh", () => {
  let root: string;
  let repository: string;
  const envFile = () => join(root, "env");
  const nodeBin = () => join(root, "nvm/versions/node/v99.1.0/bin");

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "session-start-"));
    repository = join(root, "repository");
    mkdirSync(join(repository, "node_modules"), { recursive: true });
    execFileSync("git", ["init", "-q", repository]);
    execFileSync("git", ["-C", repository, "config", "core.hooksPath", ".githooks"]);
    writeFileSync(join(repository, ".nvmrc"), "99.1.0\n");
    writeFileSync(join(repository, ".denylist"), "");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  function installNode() {
    mkdirSync(nodeBin(), { recursive: true });
    writeFileSync(join(nodeBin(), "node"), "#!/bin/sh\necho v99.1.0\n");
    chmodSync(join(nodeBin(), "node"), 0o755);
  }

  const run = (env: Record<string, string> = { CLAUDE_ENV_FILE: envFile() }) =>
    execFileSync("bash", [SCRIPT], { encoding: "utf8", env: { PATH: process.env.PATH!, NVM_DIR: join(root, "nvm"), CLAUDE_PROJECT_DIR: repository, ...env } });

  it("puts the pinned Node.js on the PATH and says nothing when all is well", () => {
    installNode();
    expect(run()).toBe("");
    const version = execFileSync("bash", ["-c", `. "${envFile()}"; node --version`], { encoding: "utf8", env: { PATH: process.env.PATH! } });
    expect(version.trim()).toBe("v99.1.0");
    // The hooks path may be absolute.
    execFileSync("git", ["-C", repository, "config", "core.hooksPath", join(repository, ".githooks")]);
    expect(run()).toBe("");
  });

  it("says how to go on when the version is not installed, or the PATH cannot be set", () => {
    expect(run()).toContain("Node.js v99.1.0 (.nvmrc) is not installed");
    expect(existsSync(envFile())).toBe(false);
    installNode();
    expect(run({})).toContain(`export PATH=${nodeBin()}:$PATH`);
  });

  it("names missing git hooks, denylist and packages, and still succeeds", () => {
    installNode();
    execFileSync("git", ["-C", repository, "config", "--unset", "core.hooksPath"]);
    rmSync(join(repository, ".denylist"));
    rmSync(join(repository, "node_modules"), { recursive: true });
    const lines = run().trim().split("\n");
    expect(lines).toHaveLength(3);
    expect(lines.join(" ")).toMatch(/npm ci.*git hooks are off.*no \.denylist/);
    expect(readFileSync(envFile(), "utf8")).toContain("export PATH=");
  });
});
