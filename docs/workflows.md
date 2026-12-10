# Workflows

Every automated pipeline of the repository: what starts it, what it does, and what it may change. The files are in [`.github/workflows/`](../.github/workflows/); the scripts they run are in [`scripts/`](../scripts/).

## Overview

| Workflow | Starts on | Does | May change |
|---|---|---|---|
| [CI](../.github/workflows/ci.yml) | Every push and pull request; dispatch | Formatting, lint, typecheck, unit and Apps Script tests, generated files up to date, end-to-end tests | Nothing |
| [Secret scan](../.github/workflows/secret-scan.yml) | Every push and pull request; dispatch | Generic secret and ID patterns, commit e-mail addresses, gitleaks over the whole history | Nothing |
| [Pages](../.github/workflows/pages.yml) | Push to `main`, pull requests; dispatch | Builds the web app; on `main` deploys it to GitHub Pages | The live site |
| [Security audit](../.github/workflows/security-audit.yml) | 04:17 and 16:17 UTC; dispatch | Fixes vulnerable dependencies, verifies, opens a PR, runs the workflows on it, **merges** it | `main`, the live site |
| [Dependency upgrade](../.github/workflows/dependency-upgrade.yml) | 05:43 and 17:43 UTC; dispatch | Upgrades dependencies, verifies, opens a PR, runs the workflows on it | A PR only |

Locally, git hooks in [`.githooks/`](../.githooks/) run before anything reaches GitHub:

| Hook | Checks |
|---|---|
| pre-commit | Staged files: secret patterns, real IDs, the local `.denylist`, the noreply commit e-mail; Prettier formatting and ESLint on the staged version of each file, without changing anything ([formatting and lint](#formatting-and-lint)) |
| commit-msg | The commit message, with the same checks |
| pre-push | Every commit's author, committer and co-author e-mail is a noreply address |

## Formatting and lint

**Prettier** formats TypeScript, Vue, JavaScript, JSON, CSS, HTML and YAML; **ESLint** lints every TypeScript, Vue and JavaScript file ([`eslint.config.mjs`](../eslint.config.mjs)). Both are the usual tools for Vue and TypeScript, and the only ones that check Vue templates fully.

- **`printWidth: 160`** is the width the code was written to before Prettier came: it gave the smallest reformat (about 550 lines, against 6,000 at the default 80), so open branches rebased with few conflicts. Comments are not rewrapped and stay at about 100 characters.
- **Markdown is not formatted:** Prettier would re-pad every table row whenever one cell grows. Generated files (`apps-script/generated-rules.js`, `package-lock.json`) and `app/android/` are left alone too ([`.prettierignore`](../.prettierignore)).
- **Four type-aware ESLint rules** (`no-floating-promises`, `no-misused-promises`, `await-thenable`, `no-unnecessary-type-assertion`) catch the async mistakes that matter here (Google API calls, Playwright steps). Not the whole `recommendedTypeChecked` set: its `no-unsafe-*` rules mostly report `.vue` imports, which typescript-eslint sees as `any`. Type information comes from `parserOptions.project`; the project service rebuilt the program for every `.vue` file and took eight times as long.
- **Apps Script** files are linted as scripts, with the Apps Script services and every top-level declaration of `apps-script/*.js` as globals, so `no-undef` still catches typos.
- **The pre-commit hook fails and changes nothing** ([`scripts/check-staged.mjs`](../scripts/check-staged.mjs)): it checks the staged version of each file and never fixes and re-stages. Re-staging a partially staged file would commit its unstaged hunks, and avoiding that needs a stash, which every worktree (and every parallel AI session) shares.
- The whole-repository reformat is one commit, listed in [`.git-blame-ignore-revs`](../.git-blame-ignore-revs), so `git blame` skips it.
- **Not yet:** Oxfmt, once it reaches 1.0 (it reads Prettier's options), and Oxlint, once it lints Vue templates. Biome's Vue support was experimental.

## Pull requests and `main`

```mermaid
flowchart LR
    pr[Pull request] --> ci[CI:<br/>format, lint, typecheck,<br/>tests, generated files, e2e]
    pr --> scan[Secret scan]
    pr --> build[Pages: build only]
    ci & scan & build --> merge{All green?}
    merge -->|merge commit| main[main]
    main --> ci2[CI] & scan2[Secret scan]
    main --> deploy[Pages: build + deploy<br/>tomas-skalicky.github.io/home-finance]
```

CI fails when a generated file is out of date: the Apps Script rules bundle (`npm run build:apps-script`) and the [test matrix](test-matrix.md) (`npm run docs:test-matrix`). It fails too when an ADR's "Amends" or "Supersedes" has no matching "Amended by" (or Status) line in the older ADR and in the Status column of [`docs/adr/README.md`](adr/README.md) (`node scripts/check-adr-links.mjs`, [principles](principles.md), point 5). It also fails on code that Prettier would reformat or that ESLint reports ([formatting and lint](#formatting-and-lint)); `npm run format` and `npm run lint -- --fix` fix most of it. Run `npm run verify` locally to get the same result before pushing.

`main` is protected by the repository ruleset **Protect main** (Settings → Rules → Rulesets), with no bypass, the owner included:

- Changes reach `main` only through a pull request, merged as a merge commit. No review approval is required, since the owner is the only reviewer.
- The checks `test` and `e2e` (CI), `scan` (Secret scan) and `build` (Pages) must pass on the pull request's last commit, reported by GitHub Actions. The branch does not have to be up to date with `main` first.
- Force pushes to `main` and deleting it are blocked.

The security audit's own merge passes these rules too: the workflows it dispatches on the pull request branch report the same checks on the same commit.

## Scheduled dependency automation

### SCN-DEP-POLICY: Dependency policy

Only versions published **at least 14 days ago** are used, unless a newer version fixes a vulnerability with a **CVSS score of 7 or more**. An advisory without a score counts by its severity: critical 9.0, high 7.5, moderate 5.0, low 3.0. Some major versions are held back, each with a reason in [`scripts/dependency-policy.mjs`](../scripts/dependency-policy.mjs) (`HOLDS`): TypeScript below 7 because vue-tsc does not support it yet, `@types/node` below 23 because the project runs Node.js 22.

Every version is **pinned exactly**, so that a version changes only through a reviewed commit and the versions CI tests are the ones in the repository: dependencies in the three `package.json` files and `overrides` carry no `~` or `^`, `.npmrc` sets `save-exact=true` so `npm install <pkg>` writes an exact version too, and a unit test fails on any range. Node.js is pinned in [`.nvmrc`](../.nvmrc): every workflow reads it (`node-version-file`), `engines.node` repeats it, and `engine-strict=true` makes `npm install` and `npm ci` refuse any other Node.js version. The automation does not upgrade Node.js; change `.nvmrc` and `engines.node` together by hand (the test checks that they match). The cost: every machine needs exactly that Node.js version (`nvm install` reads `.nvmrc`), and Node.js patch releases arrive only when someone bumps it.

```mermaid
flowchart TD
    v[Candidate version] --> pre{Prerelease?}
    pre -->|yes| no[Not used]
    pre -->|no| hold{Above a held major?}
    hold -->|yes| no
    hold -->|no| age{Published ≥ 14 days ago?}
    age -->|yes| yes[Allowed]
    age -->|no| sec{Fixes a vulnerability<br/>with score ≥ 7?}
    sec -->|yes| yes
    sec -->|no| no
```

### How a run works

Both workflows run [`scripts/dependency-automation.sh`](../scripts/dependency-automation.sh) with `audit` or `upgrade`:

```mermaid
sequenceDiagram
    participant W as Scheduled workflow
    participant P as dependency-policy.mjs
    participant V as npm run verify
    participant GH as GitHub
    participant O as Owner
    W->>P: audit / upgrade under the policy
    alt nothing to change
        P-->>W: done
    else package files changed
        W->>V: format, lint, typecheck, bundle, tests, web + Android builds, e2e, secret scan
        alt upgrade fails
            W->>P: retry without major versions
            W->>V: verify again
        end
        W->>GH: commit to automation/…, open or update the PR
        GH-->>O: review request and assignment (e-mail)
        W->>GH: dispatch CI, Secret scan, Pages on the PR, then wait
        alt any fails
            W->>GH: comment, stop (run fails, GitHub e-mails the owner)
        else audit and all green
            W->>GH: merge, dispatch CI, Secret scan, Pages on main (deploy)
        end
    end
```

- **Security audit**: `npm audit fix` from versions old enough; then, for vulnerabilities scoring 7 or more, any fix. That moves transitive dependencies only, because direct ones are pinned exactly: a vulnerable direct dependency is pinned to the newest allowed version of its current major instead. For a serious transitive vulnerability whose fix the depending package does not allow, an exact `overrides` entry in the root `package.json`. What stays open is listed in the PR and the run summary. A passing run is merged.
- **Dependency upgrade**: each direct dependency pinned to its newest allowed version, then the lockfile from versions old enough. While any pin is newer than the cut-off (a security fix, or a version pinned by hand), npm cannot resolve it with `--before`, so only the changed dependencies move and the report names those pins. If the checks fail, it retries without major versions. The PR is left for the owner.
- Both share a concurrency group, so they never change the lockfile at the same time. An open automation PR is updated by the next run instead of opening another.
- Why the dispatching: pull requests, pushes and merges made with the workflow's own token do not start other workflows. Dispatching them does.

### Requirements and limits

- **Repository setting**: Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to create and approve pull requests" must be on; otherwise the run fails with that hint. Default token permissions stay read-only; the two workflows ask for write access explicitly.
- **Notifications** reach the owner as a review request on each PR, and as GitHub's e-mail for failed scheduled runs.
- GitHub pauses scheduled workflows in a repository without activity for 60 days; a push or a manual run starts them again.
- Run by hand: `gh workflow run security-audit.yml` or `gh workflow run dependency-upgrade.yml`. Preview locally without changing anything: `node scripts/dependency-policy.mjs audit --dry-run` (or `upgrade --dry-run`).
