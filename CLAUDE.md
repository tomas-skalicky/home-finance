# CLAUDE.md

Guide for Claude Code sessions in this repository. It points into `docs/` instead of repeating it; read the linked page when a task touches that area.

## Layout

| Path | What |
|---|---|
| `app/` | Vue 3 + Vite + Capacitor app (web on GitHub Pages, Android). Texts in `app/src/i18n/` |
| `packages/rules/` | Pure TypeScript rules shared by the app and Apps Script; sheet names and header texts in `src/sheets.ts` |
| `apps-script/` | Apps Script bound to the spreadsheet. `generated-rules.js` is the bundle of `packages/rules`, built by `npm run build:apps-script` and **committed up to date** (CI checks it) |
| `e2e/` | Playwright tests of the production build against a fake Google in `e2e/fakes/` |
| `test/apps-script/` | Vitest tests of the Apps Script code in a sandbox harness (`harness.ts`) |
| `scripts/` | `verify.sh`, secret scan, Apps Script bundle, test matrix, dependency automation |
| `docs/` | Architecture, scenarios, manual testing, workflows, ADRs |

## Commands

| What | Command |
|---|---|
| Everything CI runs (format check, lint, typecheck, bundle, tests, matrix check, ADR back-links, builds, e2e, secret scan) | `npm run verify` |
| Unit and Apps Script tests | `npm test` |
| End-to-end tests (desktop and phone projects) | `npm run e2e` |
| One e2e file | `npx playwright test -c e2e e2e/<file>.spec.ts --project=desktop` |
| Typecheck (all workspaces and `e2e/`) | `npm run typecheck` |
| Format every file with Prettier / only check | `npm run format` / `npm run format:check` |
| Lint with ESLint (`-- --fix` fixes what it can) | `npm run lint` |
| Rebuild the Apps Script rules bundle after changing `packages/rules` | `npm run build:apps-script` |
| Regenerate `docs/test-matrix.md` | `npm run docs:test-matrix` |

Keep test output short: `npm run verify` already uses compact reporters. Vitest switches to its
`minimal` reporter by itself inside Claude Code. For Playwright add `--reporter=dot`
(`npm run e2e -- --reporter=dot`); failures still print in full. Run the narrowest check that
proves a change, and `npm run verify` once before pushing.

## Conventions

- **Public repository, no personal data or real IDs** in files, commits or examples (ADR-0001). Use made-up names and `example.com`. A secret scan (`scripts/check-secrets.mjs`) runs in the git hooks (`.githooks/`, needs the git-ignored `.denylist`) and in CI.
- **Never read or change the real spreadsheet**, its Apps Script or its mails and drafts, also not through a connector (Google Sheets, Drive, Gmail) or `clasp`, and never copy values from them into the repository. Use the demo data and `e2e/fakes`. The owner runs `clasp push`.
- **`.claude/settings.json`** denies what must not happen by mistake: `clasp push`, skipping the git hooks, force pushes, reading the private files, editing generated files by hand. Don't look for a way around a rule; tell the owner.
- **Formatting and lint:** Prettier (printWidth 160) and ESLint, see `docs/workflows.md` (Formatting and lint). The pre-commit hook checks the staged files and fails without changing them: run `npm run format` (and fix lint findings), stage, commit again. Switch a rule off only in `eslint.config.mjs`, with the reason next to it.
- **Commits:** conventional commits (`feat(app): …`, `fix(rules): …`, `docs: …`, `test(e2e): …`, `ci: …`, `chore: …`) with a detailed body saying what changed and why.
- **Pull requests** are merged as merge commits.
- **Scenarios** live in `docs/business-logic.md` as `### SCN-…: Title`. Tests carry a `// covers: SCN-…` comment on the line above `describe`/`it`/`test`; this feeds `docs/test-matrix.md`, so run `npm run docs:test-matrix` after changing tests or scenarios (CI fails when it is stale).
- **Decisions:** an ADR in `docs/adr/` only for a decision that is costly to reverse (where the data lives, the framework); not for feature behaviour, column or sheet names, UI details, defaults or tooling, whose reasons go into the scenario, a code comment or the commit message. Accepted ADRs are not rewritten: a new one amends or supersedes them (`docs/principles.md`, rule 5).
- **Behaviour changes update the docs** in the same pull request.
- **i18n:** `app/src/i18n/cs.ts` and `sk.ts` must have the same keys (a test checks it). vue-i18n treats `@`, `{`, `}` and `|` as message syntax: escape them as `{'@'}`, `{'{'}`, `{'}'}`, `{'|'}`.
- **Columns are found by header text, never by letter** (`packages/rules/src/columns.ts`), so the owner can move or add columns.
- UI texts and sheet names are quoted exactly as the app shows them, in Czech.

## Working practices

- **One session per pull request.** Start a new session for the next pull request instead of continuing one long chat.
- **Check the app in fake-Google mode**, not in a real browser or on the phone:
  - the Playwright e2e tests with `e2e/fakes` (add or extend a spec for new behaviour), or
  - `npm run build:e2e -w app` then `npm run preview:e2e -w app` (port 5174) for a look by hand.
- Don't use screenshot-driven browser or phone checks unless the owner asks for them. When checking UI, read the page's text or accessibility tree rather than taking screenshots.

## Where to read more

- `docs/architecture.md`: the parts and how they talk to each other
- `docs/business-logic.md`: what the app and Apps Script do, scenario by scenario. **Don't read it whole** (over 10,000 words): `grep -n "^### SCN-" docs/business-logic.md` lists the scenarios with their lines; read only the sections of the task.
- `docs/test-matrix.md` is generated and never worth reading whole: `grep` it for the scenario to find its tests
- `docs/manual-testing.md`: running everything locally, manual checklist
- `docs/workflows.md`: CI, deployment, scheduled automation, git hooks
- `docs/adr/`: decisions and why
