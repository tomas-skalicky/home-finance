#!/usr/bin/env bash
# Every automated check of the repository, in the order CI runs them. Used by the dependency
# automation before it opens a pull request, and by developers before pushing (npm run verify).
set -euo pipefail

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
npm test

step "Test matrix (docs/test-matrix.md) is up to date"
node scripts/generate-test-matrix.mjs --check

step "Web build"
npm run build

step "Android web build and Capacitor sync (exercises the Capacitor CLI)"
npm run build:android

step "End-to-end tests"
if [[ "${CI:-}" == "true" ]]; then npx playwright install --with-deps chromium; fi
npm run e2e

step "Secret scan"
node scripts/check-secrets.mjs --all

printf '\n\033[1m✅ All checks passed.\033[0m\n'
