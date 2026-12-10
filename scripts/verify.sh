#!/usr/bin/env bash
# Every automated check of the repository, in the order CI runs them. Used by the dependency
# automation before it opens a pull request, and by developers before pushing (npm run verify).
set -euo pipefail

# Compact test output: only failures print in full, passing tests are a summary or a dot. In CI
# Playwright keeps the reporters of e2e/playwright.config.ts (github annotations and the HTML report).
VITEST_ARGS=(--reporter=minimal)
PLAYWRIGHT_ARGS=()
if [[ "${CI:-}" != "true" ]]; then PLAYWRIGHT_ARGS=(--reporter=dot); fi

step() { printf '\n\033[1m▶ %s\033[0m\n' "$1"; }

step "Formatting (Prettier)"
npm run format:check

step "Lint (ESLint)"
npm run lint

step "Typecheck"
npm run typecheck

step "Apps Script rules bundle (rebuilt; a dependency update may change it)"
npm run build:apps-script

step "Unit and Apps Script tests"
# npm test, with the reporter passed to each of its vitest runs (keep in sync with package.json).
npm test --workspaces --if-present -- "${VITEST_ARGS[@]}"
npx vitest run --root test "${VITEST_ARGS[@]}"

step "Test matrix (docs/test-matrix.md) is up to date"
node scripts/generate-test-matrix.mjs --check

step "ADR back-links (every \"Amends\" has its \"Amended by\")"
node scripts/check-adr-links.mjs

step "Web build"
npm run build

step "Android web build and Capacitor sync (exercises the Capacitor CLI)"
npm run build:android

step "End-to-end tests"
if [[ "${CI:-}" == "true" ]]; then npx playwright install --with-deps chromium; fi
npm run e2e -- "${PLAYWRIGHT_ARGS[@]}"

step "Secret scan"
node scripts/check-secrets.mjs --all

printf '\n\033[1m✅ All checks passed.\033[0m\n'
