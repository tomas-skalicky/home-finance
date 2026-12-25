#!/usr/bin/env bash
# Runs at the start of every Claude Code session (.claude/settings.json, docs/workflows.md). It puts the
# Node.js version of .nvmrc on the session's PATH, because the default one of the computer is often
# another and npm then refuses to install, and says what else is missing. What it prints, the session
# reads. It installs and changes nothing in the repository, and never fails the start.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/..}" || exit 0

version="$(tr -d '[:space:]' <.nvmrc)"
bin="${NVM_DIR:-$HOME/.nvm}/versions/node/v$version/bin"
if [[ "$(node --version 2>/dev/null)" != "v$version" ]]; then
  if [[ -x "$bin/node" && -n "${CLAUDE_ENV_FILE:-}" ]]; then
    printf 'export PATH=%q:"$PATH"\n' "$bin" >>"$CLAUDE_ENV_FILE"
  elif [[ -x "$bin/node" ]]; then
    echo "The default Node.js is not v$version (.nvmrc). Start commands with: export PATH=$bin:\$PATH"
  else
    echo "Node.js v$version (.nvmrc) is not installed, and npm refuses any other. Ask the owner to run: nvm install"
  fi
fi

[[ -d node_modules ]] || echo "node_modules is missing: run npm ci."
# Relative as in the README, or absolute.
[[ "$(git rev-parse --git-path hooks)" == *.githooks ]] ||
  echo "The git hooks are off, so nothing checks a commit for private data. Do not commit; ask the owner to run: git config core.hooksPath .githooks"
[[ -f .denylist ]] || echo "There is no .denylist here, so the pre-commit hook refuses every commit. Ask the owner to copy it from the main checkout."
exit 0
