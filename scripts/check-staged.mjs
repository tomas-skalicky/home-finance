#!/usr/bin/env node
// Pre-commit check of the staged files with Prettier and ESLint (docs/workflows.md, Formatting and
// lint). It checks the staged version of each file (what the commit will contain), not the working
// tree, and changes nothing:
// on a problem the commit fails and the message says how to fix it.
// npm run verify and CI check the whole repository; this checks only what is being committed.
import { execFileSync } from "node:child_process";
import { ESLint } from "eslint";
import * as prettier from "prettier";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// Added, copied, modified or renamed: deleted files have nothing to check.
const files = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").split("\0").filter(Boolean);
const stagedText = new Map();
const staged = (file) => {
  if (!stagedText.has(file)) stagedText.set(file, git("show", `:${file}`));
  return stagedText.get(file);
};

const unformatted = [];
for (const file of files) {
  const info = await prettier.getFileInfo(file, { ignorePath: [".gitignore", ".prettierignore"] });
  if (info.ignored || !info.inferredParser) continue;
  const options = await prettier.resolveConfig(file);
  if (!(await prettier.check(staged(file), { ...options, filepath: file }))) unformatted.push(file);
}

const eslint = new ESLint();
const results = [];
// Vue files first: once a .ts file has been linted, the TypeScript program it built (without the
// .vue extension) is reused, and every later .vue file fails with "none of those TSConfigs include
// this file".
const vueFirst = [...files].sort((a, b) => Number(b.endsWith(".vue")) - Number(a.endsWith(".vue")));
for (const file of vueFirst) {
  // Only files the config lints (TypeScript, Vue, JavaScript) and does not ignore.
  if ((await eslint.isPathIgnored(file)) || !(await eslint.calculateConfigForFile(file))) continue;
  results.push(...(await eslint.lintText(staged(file), { filePath: file })));
}
const lintErrors = results.filter((result) => result.errorCount > 0 || result.warningCount > 0);

if (unformatted.length === 0 && lintErrors.length === 0) process.exit(0);

if (unformatted.length > 0) {
  console.error(`✋ Not formatted with Prettier:\n${unformatted.map((file) => `  ${file}`).join("\n")}`);
  console.error(`   Fix: npx prettier --write ${unformatted.join(" ")}  (or npm run format), then git add them.\n`);
}
if (lintErrors.length > 0) {
  console.error((await eslint.loadFormatter("stylish")).format(lintErrors).trim());
  const lintFiles = lintErrors.map((result) => result.filePath.replace(`${process.cwd()}/`, ""));
  console.error(`   Fix the findings above (npx eslint --fix ${lintFiles.join(" ")} fixes some), then git add them.\n`);
}
console.error("The check reads the staged version of each file: stage your fixes before committing again.");
process.exit(1);
