#!/usr/bin/env node
// Bundles packages/rules into apps-script/generated-rules.js for Apps Script (see ADR-0002).
// Apps Script has no modules: the bundle defines one global, HomeFinanceRules.
// Run after every change in packages/rules; CI fails if the committed file is out of date.
import { build } from "esbuild";

await build({
  entryPoints: ["packages/rules/src/index.ts"],
  outfile: "apps-script/generated-rules.js",
  bundle: true,
  format: "iife",
  globalName: "HomeFinanceRules",
  // Apps Script's V8 runtime.
  target: "es2020",
  charset: "utf8",
  legalComments: "none",
  banner: {
    js: "// Generated from packages/rules by scripts/build-apps-script-rules.mjs. Do not edit.\n// eslint-disable",
  },
  logLevel: "warning",
});
