#!/usr/bin/env bash
# Runs the scheduled dependency automation (docs/workflows.md):
#   audit    fix vulnerabilities, verify, open a PR, run the workflows on it, merge it
#   upgrade  upgrade dependencies, verify, open a PR, run the workflows on it (no merge)
# Both follow the dependency policy in scripts/dependency-policy.mjs. Needs GH_TOKEN with
# contents, pull-requests, issues and actions write access, and GITHUB_REPOSITORY_OWNER.
set -euo pipefail

MODE="${1:?audit or upgrade}"
case "$MODE" in
  audit) BRANCH="automation/security-fixes"; TITLE="fix(deps): fix vulnerable dependencies"; MERGE=true ;;
  upgrade) BRANCH="automation/dependency-upgrades"; TITLE="chore(deps): upgrade dependencies"; MERGE=false ;;
  *) echo "Unknown mode: $MODE" >&2; exit 2 ;;
esac
OWNER="${GITHUB_REPOSITORY_OWNER:?}"
PACKAGE_FILES=(package.json package-lock.json app/package.json packages/rules/package.json)
WORKFLOWS=(ci.yml secret-scan.yml pages.yml)

changed() { [[ -n "$(git status --porcelain -- "${PACKAGE_FILES[@]}")" ]]; }
reset_packages() { git checkout -- "${PACKAGE_FILES[@]}" apps-script/generated-rules.js; npm ci; }
summary() { if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then printf '%s\n' "$1" >>"$GITHUB_STEP_SUMMARY"; fi; echo "$1"; }

# 1. Apply the policy.
node scripts/dependency-policy.mjs "$MODE"
if ! changed; then summary "Nothing to change."; exit 0; fi

# 2. Verify everything locally in the job. An upgrade that breaks something is retried without
#    major versions; a security fix that breaks something fails the run (GitHub notifies the owner).
if ! npm run verify; then
  if [[ "$MODE" == "audit" ]]; then summary "❌ The security fixes break a check. Fix by hand; see the log."; exit 1; fi
  summary "⚠️ The upgrade with major versions breaks a check; retrying without major versions."
  reset_packages
  node scripts/dependency-policy.mjs upgrade --no-major
  if ! changed; then summary "No upgrade without major versions either."; exit 1; fi
  npm run verify || { summary "❌ The upgrade without major versions breaks a check too. See the log."; exit 1; }
  TITLE="chore(deps): upgrade dependencies (without major versions)"
fi
{
  echo
  echo "### Verified in the workflow"
  echo
  echo "Typecheck, Apps Script bundle, unit and Apps Script tests, web build, Android build with Capacitor sync, end-to-end tests and secret scan passed (\`npm run verify\`)."
  echo
  echo "_Opened by the scheduled workflow \`${GITHUB_WORKFLOW:-dependency automation}\` ([run](${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-}/actions/runs/${GITHUB_RUN_ID:-})). @${OWNER} is asked to review._"
} >>automation-report.md

# 3. Commit to the automation branch and open (or update) its pull request.
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git switch -C "$BRANCH"
git add -- "${PACKAGE_FILES[@]}" apps-script/generated-rules.js
git commit -q -m "$TITLE" -m "Applied by scripts/dependency-automation.sh $MODE under the dependency policy (docs/workflows.md)."
git push --force origin "$BRANCH"
SHA="$(git rev-parse HEAD)"
NUMBER="$(gh pr list --head "$BRANCH" --state open --json number -q '.[0].number')"
if [[ -z "$NUMBER" ]]; then
  gh pr create --base main --head "$BRANCH" --title "$TITLE" --body-file automation-report.md --assignee "$OWNER" --reviewer "$OWNER" || {
    summary "❌ Could not open the pull request. Check that Settings → Actions → General → Workflow permissions → \"Allow GitHub Actions to create and approve pull requests\" is on (docs/workflows.md)."
    exit 1
  }
  NUMBER="$(gh pr list --head "$BRANCH" --state open --json number -q '.[0].number')"
else
  gh pr edit "$NUMBER" --title "$TITLE" --body-file automation-report.md
  gh pr comment "$NUMBER" --body "Updated by the scheduled run ${GITHUB_RUN_ID:-}: new changes at ${SHA:0:7}."
fi
summary "Pull request: #$NUMBER"

# 4. Run the repository's workflows on the pull request. Changes pushed with the workflow token do
#    not trigger them by themselves, but dispatching them does.
for workflow in "${WORKFLOWS[@]}"; do gh workflow run "$workflow" --ref "$BRANCH"; done
failed=()
for workflow in "${WORKFLOWS[@]}"; do
  run_id=""
  for _ in $(seq 1 30); do
    run_id="$(gh run list --workflow "$workflow" --branch "$BRANCH" --event workflow_dispatch --json databaseId,headSha \
      -q "[.[] | select(.headSha == \"$SHA\")][0].databaseId")"
    [[ -n "$run_id" ]] && break
    sleep 10
  done
  if [[ -z "$run_id" ]] || ! gh run watch "$run_id" --exit-status --interval 30 >/dev/null; then failed+=("$workflow"); fi
done
if (( ${#failed[@]} > 0 )); then
  gh pr comment "$NUMBER" --body "❌ Workflows failed on ${SHA:0:7}: ${failed[*]}. Not merged; please have a look."
  summary "❌ Workflows failed: ${failed[*]}"
  exit 1
fi
gh pr comment "$NUMBER" --body "✅ CI, secret scan and Pages build passed on ${SHA:0:7}."

# 5. Security fixes are merged right away; the workflows then run on main (deploy included),
#    because a merge with the workflow token does not trigger them either.
if [[ "$MERGE" == "true" ]]; then
  gh pr merge "$NUMBER" --merge --delete-branch
  for workflow in "${WORKFLOWS[@]}"; do gh workflow run "$workflow" --ref main; done
  summary "✅ Merged #$NUMBER and started CI, secret scan and the Pages deploy on main."
fi
