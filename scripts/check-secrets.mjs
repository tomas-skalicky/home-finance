#!/usr/bin/env node
// Blocks commits that would put real document IDs, secrets or personal data into this public repository.
// See docs/adr/0001-public-repository-data-only-in-google-sheets.md.
//
// Usage:
//   node scripts/check-secrets.mjs --staged         pre-commit: staged files, generic checks + local denylist
//   node scripts/check-secrets.mjs --message <file> commit-msg: the commit message, generic checks + local denylist
//   node scripts/check-secrets.mjs --all            CI: all tracked files, generic checks (+ denylist if present)
//   node scripts/check-secrets.mjs --commits        CI and pre-push: every commit's author, committer and
//                                                   co-author emails must be noreply addresses
//
// Findings are printed masked, because CI logs of a public repository are public too.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const DENYLIST_FILE = ".denylist";
const ALLOWLIST_FILE = ".secret-scan-allowlist";
const NOREPLY_EMAIL_SUFFIX = "@users.noreply.github.com";
// GitHub commits web merges as "GitHub <noreply@github.com>"; Claude Code adds a co-author trailer.
const OTHER_ALLOWED_EMAILS = ["noreply@github.com", "noreply@anthropic.com"];
const isAllowedEmail = (email) =>
  email.toLowerCase().endsWith(NOREPLY_EMAIL_SUFFIX) || OTHER_ALLOWED_EMAILS.includes(email.toLowerCase());

// Files that must never be committed, whatever they contain.
const FORBIDDEN_PATHS = [".clasp.json", ".clasprc.json", DENYLIST_FILE];
const FORBIDDEN_PATH_PATTERNS = [/(^|\/)\.env(\..+)?$/];
// Matched by file name in any folder, like the "!.env.example" rule in .gitignore. Their contents are still scanned.
const ALLOWED_FILE_NAMES = [".env.example"];

// Google document IDs (spreadsheets, scripts, Drive files) and most API keys and tokens are long
// tokens of letters, digits, "-" and "_". Requiring upper case, lower case and a digit keeps
// ordinary identifiers and lower-case hex hashes from matching.
const TOKEN_PATTERN = /[A-Za-z0-9_-]{33,}/g;
const looksLikeId = (token) => /[A-Z]/.test(token) && /[a-z]/.test(token) && /[0-9]/.test(token);

const SECRET_PATTERNS = [
  { name: "Google API key", pattern: /AIza[0-9A-Za-z_-]{35}/g },
  { name: "Google OAuth client secret", pattern: /GOCSPX-[0-9A-Za-z_-]{20,}/g },
  { name: "private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: "GitHub token", pattern: /gh[pousr]_[0-9A-Za-z]{30,}/g },
];

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function gitBuffer(...args) {
  return execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024 });
}

// Lower case without diacritics, so "Nováková" in the denylist also catches "novakova".
function fold(text) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function mask(value) {
  return value.length <= 6 ? "***" : `${value.slice(0, 4)}…(${value.length} chars)`;
}

function readListFile(path) {
  if (!existsSync(path)) return null;
  return readFileSync(path, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

function loadAllowlist() {
  const entries = readListFile(ALLOWLIST_FILE) ?? [];
  return {
    tokens: new Set(entries.filter((e) => e.startsWith("token:")).map((e) => e.slice(6))),
    paths: entries.filter((e) => e.startsWith("path:")).map((e) => e.slice(5)),
  };
}

function isPathSkipped(path, allowlist) {
  return allowlist.paths.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p));
}

function isForbiddenPath(path) {
  const name = path.split("/").pop();
  if (ALLOWED_FILE_NAMES.includes(name)) return false;
  return FORBIDDEN_PATHS.includes(name) || FORBIDDEN_PATH_PATTERNS.some((p) => p.test(path));
}

function scanText(label, text, { allowlist, denylist, skipGeneric }) {
  const findings = [];
  const foldedDenylist = denylist?.map((entry) => ({ entry, folded: fold(entry) }));

  text.split(/\r?\n/).forEach((line, index) => {
    const where = `${label}:${index + 1}`;

    if (!skipGeneric) {
      for (const token of line.match(TOKEN_PATTERN) ?? []) {
        if (looksLikeId(token) && !allowlist.tokens.has(token)) {
          findings.push(`${where}: looks like a Google document ID or token: ${mask(token)}`);
        }
      }
      for (const { name, pattern } of SECRET_PATTERNS) {
        for (const match of line.match(pattern) ?? []) {
          findings.push(`${where}: looks like a ${name}: ${mask(match)}`);
        }
      }
    }

    if (foldedDenylist) {
      const foldedLine = fold(line);
      for (const { entry, folded } of foldedDenylist) {
        if (foldedLine.includes(folded)) {
          findings.push(`${where}: contains an entry of ${DENYLIST_FILE}: ${mask(entry)}`);
        }
      }
    }
  });
  return findings;
}

function isBinary(buffer) {
  return buffer.subarray(0, 8000).includes(0);
}

function scanFiles(paths, readFile, options) {
  const findings = [];
  for (const path of paths) {
    if (isForbiddenPath(path)) {
      findings.push(`${path}: this file must never be committed (see ADR-0001)`);
      continue;
    }
    // The path itself is public too.
    findings.push(...scanText(`${path} (file name)`, path, { ...options, skipGeneric: false }));

    const buffer = readFile(path);
    if (isBinary(buffer)) continue;
    const skipGeneric = isPathSkipped(path, options.allowlist);
    findings.push(...scanText(path, buffer.toString("utf8"), { ...options, skipGeneric }));
  }
  return findings;
}

function requireDenylist() {
  const denylist = readListFile(DENYLIST_FILE);
  if (denylist === null) {
    console.error(
      `✋ ${DENYLIST_FILE} is missing. Create it in the repository root with one real ID or personal string per line ` +
        `(spreadsheet IDs, Script ID, tenant names, street names, email addresses, account numbers). ` +
        `It is ignored by Git and never leaves this computer.`,
    );
    process.exit(1);
  }
  return denylist;
}

function checkCommitEmail() {
  const email = git("config", "user.email").trim();
  if (!email.endsWith(NOREPLY_EMAIL_SUFFIX)) {
    return [`commit email "${email}" is not a GitHub noreply address (*${NOREPLY_EMAIL_SUFFIX})`];
  }
  return [];
}

// Commits created on GitHub (for example a squash merge in the web UI) take the account's primary
// email as author, bypassing the local pre-commit check. This catches them in the history.
function checkCommitEmails() {
  const findings = [];
  const log = git("log", "--all", "--format=%h%x00%ae%x00%ce%x00%B%x1e");
  for (const record of log.split("\x1e").map((r) => r.trim()).filter(Boolean)) {
    const [hash, authorEmail, committerEmail, message] = record.split("\0");
    const coAuthorEmails = [...message.matchAll(/^co-authored-by:.*<([^>]+)>/gim)].map((m) => m[1]);
    for (const [role, email] of [
      ["author", authorEmail],
      ["committer", committerEmail],
      ...coAuthorEmails.map((e) => ["co-author", e]),
    ]) {
      if (!isAllowedEmail(email)) {
        findings.push(`commit ${hash}: ${role} email ${mask(email)} is not a noreply address`);
      }
    }
  }
  return findings;
}

function main() {
  const [mode, argument] = process.argv.slice(2);
  const allowlist = loadAllowlist();
  let findings;

  switch (mode) {
    case "--staged": {
      const denylist = requireDenylist();
      const paths = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").split("\0").filter(Boolean);
      findings = [
        ...checkCommitEmail(),
        ...scanFiles(paths, (path) => gitBuffer("show", `:${path}`), { allowlist, denylist }),
      ];
      break;
    }
    case "--message": {
      const denylist = requireDenylist();
      const message = readFileSync(argument, "utf8")
        .split(/\r?\n/)
        .filter((line) => !line.startsWith("#"))
        .join("\n");
      findings = scanText("commit message", message, { allowlist, denylist, skipGeneric: false });
      break;
    }
    case "--all": {
      const denylist = readListFile(DENYLIST_FILE);
      const paths = git("ls-files", "-z").split("\0").filter(Boolean);
      findings = scanFiles(paths, (path) => readFileSync(path), { allowlist, denylist });
      break;
    }
    case "--commits": {
      findings = checkCommitEmails();
      break;
    }
    default:
      console.error("Usage: check-secrets.mjs --staged | --message <file> | --all | --commits");
      process.exit(2);
  }

  if (findings.length > 0) {
    console.error("✋ Blocked: this would publish IDs, secrets or personal data (see ADR-0001):");
    for (const finding of findings) console.error(`  - ${finding}`);
    console.error(
      `If a finding is a false positive, add it to ${ALLOWLIST_FILE} ("token:<value>" or "path:<file>").`,
    );
    process.exit(1);
  }
  console.log(`✅ Secret scan (${mode}): no IDs, secrets or personal data found.`);
}

main();
