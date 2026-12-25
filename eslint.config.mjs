// ESLint configuration for the whole repository (docs/workflows.md, Formatting and lint). Formatting
// is Prettier's job: eslint-config-prettier, last in the list, switches off every rule that would
// fight it.
import { readdirSync, readFileSync } from "node:fs";
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import playwright from "eslint-plugin-playwright";
import vue from "eslint-plugin-vue";
import globals from "globals";
import tseslint from "typescript-eslint";

// Apps Script runs every .gs file in one shared global scope and has no modules, so a top-level
// declaration in one file is a global in all the others. Collect them instead of listing them by hand.
const APPS_SCRIPT_DIR = new URL("apps-script/", import.meta.url);
const appsScriptProjectGlobals = Object.fromEntries(
  readdirSync(APPS_SCRIPT_DIR)
    .filter((file) => file.endsWith(".js"))
    .flatMap((file) => [...readFileSync(new URL(file, APPS_SCRIPT_DIR), "utf8").matchAll(/^(?:function|const|let|var|class) ([A-Za-z_$][\w$]*)/gm)])
    .map((match) => [match[1], "readonly"]),
);
// The Apps Script services the scripts use (https://developers.google.com/apps-script/reference).
const appsScriptServices = Object.fromEntries(
  [
    "CacheService",
    "Gmail",
    "GmailApp",
    "LockService",
    "Logger",
    "MailApp",
    "PropertiesService",
    "ScriptApp",
    "Session",
    "SpreadsheetApp",
    "UrlFetchApp",
    "Utilities",
  ].map((name) => [name, "readonly"]),
);

// Type-aware rules, only where a tsconfig covers the file. A chosen few instead of
// recommendedTypeChecked: its no-unsafe-* rules mostly report the `any` that typescript-eslint
// sees for imports of .vue files (only vue-tsc understands them), not real problems.
const typeAwareRules = {
  "@typescript-eslint/await-thenable": "error",
  "@typescript-eslint/no-floating-promises": "error",
  "@typescript-eslint/no-misused-promises": "error",
  "@typescript-eslint/no-unnecessary-type-assertion": "error",
};

export default defineConfig(
  globalIgnores([
    "**/node_modules/",
    "**/dist/",
    "**/dist-e2e/",
    "app/android/",
    "apps-script/generated-rules.js",
    "**/test-results/",
    // Worktrees of other Claude Code sessions (git-excluded): each is a whole checkout of its own.
    ".claude/worktrees/",
    "**/playwright-report/",
    "**/coverage/",
  ]),

  js.configs.recommended,
  tseslint.configs.recommended,
  vue.configs["flat/recommended"],

  {
    rules: {
      // typescript-eslint's version of the rule, for JavaScript too (it parses every file).
      // Unused arguments are kept on purpose when prefixed with _; unused caught errors are fine.
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrors: "none" }],
      // Czech amounts and dates use non-breaking spaces ("1 000,00 Kč") in strings, templates and
      // regular expressions on purpose. Elsewhere such a space is still an error.
      "no-irregular-whitespace": ["error", { skipStrings: true, skipTemplates: true, skipRegExps: true }],
    },
  },

  // The Vue app (browser) and the shared rules package (pure TypeScript).
  {
    files: ["app/**/*.{ts,vue}", "packages/**/*.ts"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["**/*.vue"],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: [".vue"] } },
    rules: {
      // TypeScript checks names in <script lang="ts"> (vue-tsc); no-undef does not know type-only globals.
      "no-undef": "off",
      // Single-word view names (App, Pager) are fine in an app that is not a component library.
      "vue/multi-word-component-names": "off",
    },
  },
  {
    files: ["app/src/**/*.{ts,vue}", "app/vite.config.ts", "packages/rules/src/**/*.ts", "e2e/**/*.ts"],
    // `project`, not `projectService`: with the project service every .vue file rebuilt the
    // TypeScript program and the lint took 50 s instead of 6 s.
    languageOptions: {
      parserOptions: { project: ["app/tsconfig.json", "packages/rules/tsconfig.json", "e2e/tsconfig.json"], tsconfigRootDir: import.meta.dirname },
    },
    rules: typeAwareRules,
  },

  // Node: build and automation scripts, configs, unit tests of Apps Script and scripts.
  {
    files: ["scripts/**/*.mjs", "test/**/*.ts", "e2e/**/*.ts", "**/*.config.{ts,mjs}"],
    languageOptions: { globals: globals.node },
  },

  // Apps Script: plain JavaScript scripts in one global scope (see the top of this file).
  {
    files: ["apps-script/**/*.js"],
    languageOptions: {
      ecmaVersion: 2020,
      sourceType: "script",
      globals: { ...appsScriptServices, ...appsScriptProjectGlobals },
    },
    rules: {
      // Each file's own top-level declarations are in the collected globals too.
      "no-redeclare": ["error", { builtinGlobals: false }],
      // Top-level functions are entry points (triggers, editor runs) or used by other files.
      "@typescript-eslint/no-unused-vars": ["error", { vars: "local", argsIgnorePattern: "^_", caughtErrors: "none" }],
    },
  },

  // Playwright end-to-end tests.
  {
    files: ["e2e/**/*.spec.ts"],
    ...playwright.configs["flat/recommended"],
  },
  {
    files: ["e2e/**/*.ts"],
    rules: {
      // Playwright fixtures must destructure their first argument, even when they need nothing: async ({}, use) => …
      "no-empty-pattern": "off",
    },
  },
  {
    files: ["e2e/fakes/**/*.ts"],
    rules: {
      // The fakes read whatever JSON the app sends to Google; typing every request shape would only repeat the real API.
      "@typescript-eslint/no-explicit-any": "off",
    },
  },

  prettier,
);
