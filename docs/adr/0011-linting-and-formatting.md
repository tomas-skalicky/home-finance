# ADR-0011: Linting with ESLint, formatting with Prettier

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

The repository had no linter and no formatter. Style was consistent by hand (double quotes, semicolons, trailing commas, two spaces), but lines ran to 160–200 characters, and nothing caught a floating promise, an unused import or a leftover `test.only` before CI or review did.

What has to be checked, about 8,600 lines of TypeScript, Vue and JavaScript in 79 files:

- **Vue 3 single-file components** with `<script setup lang="ts">` in `app/`: the script and the template both.
- **Pure TypeScript** in `packages/rules`, bundled by esbuild for Apps Script.
- **Apps Script** in `apps-script/`: plain JavaScript, no modules, every file in one global scope, Apps Script services (`SpreadsheetApp`, `UrlFetchApp`…) as globals. `apps-script/generated-rules.js` is generated and must stay untouched.
- **Playwright** end-to-end tests in `e2e/` and **vitest** unit tests.
- Node scripts in `scripts/`.

Constraints: one developer and AI sessions working on parallel branches, so the tools must be well known and stable; a pre-commit hook that stays fast; CI and `npm run verify` that stay short; versions pinned exactly ([ADR-0009](0009-exact-version-pins.md)) and at least 14 days old (dependency policy in [workflows.md](../workflows.md)).

Candidates, checked on 2026-12-03 (versions from npm, support from each project's documentation, timings measured on this repository):

| Tool | Version | Vue SFC support | Measured here |
|---|---|---|---|
| ESLint + typescript-eslint + eslint-plugin-vue | 10.15, 8.73, 10.12 | Full: script and template, the reference for Vue rules | 6 s for the whole repo with type information |
| Prettier | 3.10 | Full: script, template, style | 2.3 s for the whole repo |
| Oxlint (oxc) | 1.96 | Script blocks only; its compatibility page says no template linting yet. JS plugins are alpha and cannot parse `.vue`. Type-aware linting needs an extra TypeScript 7 backend. | 0.07 s |
| Oxfmt (oxc) | 0.81 | Vue formatted natively; pre-1.0 | 0.12 s; differs from Prettier in 3 files (12 lines) |
| Biome | 2.6 | Experimental: full Vue support behind `html.experimentalFullSupportEnabled`, some rules give false positives in `.vue` and must be switched off there | not tried |

## Decision

1. **ESLint lints** every TypeScript, Vue and JavaScript file, with flat config in [`eslint.config.mjs`](../../eslint.config.mjs):
   - `@eslint/js` and `typescript-eslint` recommended rules, `eslint-plugin-vue` `flat/recommended` (template rules included), `eslint-plugin-playwright` recommended for `e2e/*.spec.ts`.
   - **Four type-aware rules** where a tsconfig covers the file (app, rules package, e2e): `no-floating-promises`, `no-misused-promises`, `await-thenable`, `no-unnecessary-type-assertion`. The first three catch the async mistakes that matter here (Google API calls, Playwright steps). Not the whole `recommendedTypeChecked` set: its `no-unsafe-*` rules mostly report the `any` that typescript-eslint sees for `.vue` imports, which only vue-tsc understands.
   - Type information comes from `parserOptions.project`, not `projectService`: with the project service every `.vue` file rebuilt the TypeScript program, and the lint took 49 s instead of 6 s.
   - **Apps Script** files are linted as scripts (`sourceType: "script"`), with the Apps Script services as globals and every top-level declaration of every `apps-script/*.js` file as a global too, collected by the config itself. So `no-undef` still catches typos, and entry points used only by triggers are not reported as unused.
   - Each switched-off rule has its reason next to it in the config.
2. **Prettier formats** TypeScript, Vue, JavaScript, JSON, CSS, HTML and YAML. Its defaults already match the existing style; the only setting is **`printWidth: 160`**:

   | printWidth | Files changed | Lines added / removed |
   |---|---|---|
   | 80 (default) | 70 | 5,975 / 1,350 |
   | 100 | 64 | 3,230 / 756 |
   | 120 | 51 | 1,917 / 462 |
   | 140 | 47 | 1,004 / 300 |
   | **160** | **44** | **547 / 256** |
   | 180 | 46 | 420 / 311 (starts joining short lines) |

   160 is the width the code was written to: the smallest reformat, so open branches rebase with the fewest conflicts, and files keep their shape. Comments are not rewrapped by Prettier and stay at about 100 characters.
3. **Not formatted:** Markdown (Prettier would re-pad every table row whenever one cell grows: 21 files and about 290 lines on the first run, and `docs/test-matrix.md` is generated), `package-lock.json`, `apps-script/generated-rules.js`, `app/android/`, and everything in `.gitignore` (`dist*`, `test-results`, `node_modules`…). ESLint ignores the same generated and build files.
4. **Where they run:**
   - `npm run lint`, `npm run format`, `npm run format:check`.
   - `npm run verify` and CI run `format:check` and `lint` first: they are the cheapest checks.
   - The **pre-commit hook** runs Prettier and ESLint, with the same configuration as CI, on the **staged files only** ([`scripts/check-staged.mjs`](../../scripts/check-staged.mjs)). It checks the **staged version** of each file (`git show :file`), which is what the commit will contain, even when the working tree has more changes.
   - On a problem the hook **fails the commit and changes nothing**. The message lists the files and findings and the command that fixes them, and the developer stages the fix. It does not fix and re-stage automatically, because:
     - re-staging a partially staged file would commit the unstaged hunks too, and avoiding that needs a stash (lint-staged keeps a backup stash). The git stash stack is shared by every worktree, and parallel AI sessions work in worktrees of this repository;
     - a hook that changes files silently can hide what was committed. A failed check shows it, and `npm run format` or `npx eslint --fix` fix it in one step.
   - The cost: Prettier alone takes well under a second. When TypeScript or Vue files are staged, ESLint first builds the TypeScript program for the type-aware rules, which takes a few seconds.
5. **Editors:** [`.editorconfig`](../../.editorconfig) gives every editor the same basics as Prettier: UTF-8, LF, two spaces, final newline, no trailing whitespace, 160 characters. The exceptions are Markdown (trailing spaces are line breaks), generated files, and `app/android` (four spaces, as Capacitor generates it). VS Code recommends the Vue (`Vue.volar`), ESLint, Prettier and EditorConfig extensions ([`.vscode/extensions.json`](../../.vscode/extensions.json)), and [`.vscode/settings.json`](../../.vscode/settings.json) makes Prettier the default formatter, run on save.
6. **Oxlint and Oxfmt are not used yet.** At this size ESLint and Prettier together take under 10 s, so their speed buys little, and Oxlint cannot check Vue templates. Revisit when:
   - **Oxfmt reaches 1.0**: it is a drop-in replacement (it reads Prettier's options; here it differed in 3 files), and the hook and verify would get faster.
   - **Oxlint lints Vue templates**: then Oxlint plus a smaller ESLint (with `eslint-plugin-oxlint` to switch off duplicates), or Oxlint alone. Oxlint would also make the pre-commit hook much faster.
7. The whole-repository reformat is **one commit of its own**, listed in [`.git-blame-ignore-revs`](../../.git-blame-ignore-revs), so `git blame` skips it (GitHub does this automatically; locally `git config blame.ignoreRevsFile .git-blame-ignore-revs`).

## Consequences

- ✅ Formatting is no longer a review topic; AI sessions and the owner produce the same layout.
- ✅ Floating promises, misused async handlers, unused code, undefined Apps Script names, Vue template mistakes and focused Playwright tests are caught before CI.
- ✅ Both tools are the de facto standard for Vue and TypeScript: editor integrations, documentation and AI familiarity are best.
- ✅ The type-aware rules found 14 unnecessary type assertions and non-null assertions on the first run, now removed.
- ❌ Nine more devDependencies to keep updated (the dependency automation updates them like the others).
- ❌ ESLint with type information is the slowest check outside the tests and the build (about 6 s for the repository). In the pre-commit hook it adds a few seconds to every commit that stages TypeScript or Vue files.
- ❌ A commit with unformatted files fails instead of being fixed automatically; the developer runs `npm run format` and stages again.
- ❌ The reformat conflicts with every branch open at the time. Resolve by taking the branch's side and running `npm run format` again (see the pull request).
- ❌ `test/` has no tsconfig (it is not typechecked by `npm run typecheck` either), so its files get only the rules without type information.
- ESLint 10 needs Node.js 22.13 or newer; the pinned 22.23.3 ([ADR-0009](0009-exact-version-pins.md)) qualifies.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Biome (lint and format in one tool) | Vue support is experimental and behind a flag, and some rules must be switched off in `.vue` files for false positives. Its own rule set rather than eslint-plugin-vue's, and its type-aware rules use Biome's own type inference instead of the TypeScript compiler. |
| Oxlint alone | No Vue template linting; type-aware linting needs a separate backend built on TypeScript 7, while the project stays on TypeScript 6 because vue-tsc does not support 7. |
| Oxlint + ESLint | Two linters and two configs to keep in sync, to save a few seconds on a 7,000-line repository. Worth it once Oxlint covers Vue templates (Decision 6). |
| Oxfmt instead of Prettier | Prettier-compatible and 20× faster here, but still pre-1.0. Planned replacement once it is stable (Decision 6). |
| ESLint stylistic rules (`@stylistic/eslint-plugin`) instead of a formatter | Slower, and ESLint's own team moved formatting rules out of the core; the Vue community formats with Prettier. |
| Prettier's default width (80) or 100 | 3,000–6,000 changed lines and many re-wrapped statements, so every open branch conflicts heavily. |
| typescript-eslint `recommendedTypeChecked` | Its `no-unsafe-*` rules mostly report `.vue` imports seen as `any`; the four chosen rules catch the problems that matter here. |
| `@vue/eslint-config-typescript` wrapper | One more layer between the config and the plugins for a small, explicit config. |
| Prettier only in the pre-commit hook, ESLint only in verify and CI | Faster commits, but the owner wants lint findings stopped at commit time, before they spread to other branches. |
| Rules without type information in the hook | Faster, but the hook would pass what CI rejects (floating promises); one configuration for both is simpler. |
| lint-staged, fixing and re-staging automatically | Needs a backup stash to handle partially staged files, and the stash stack is shared by all worktrees used by parallel sessions. It would also be one more dependency for a 50-line script. |
| Checking the working-tree files instead of the staged versions | Simpler, but a partially staged file would be judged by content that is not being committed. |
