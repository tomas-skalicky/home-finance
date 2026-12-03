# ADR-0009: Exact version pins for dependencies and Node.js

- **Status:** Accepted
- **Date:** 2026-12-03
- **Amends:** the dependency policy in [Workflows](../workflows.md#scn-dep-policy-dependency-policy), which kept each dependency's `~` or `^` range

## Context

The `package.json` files declared ranges: `~` for most packages, `^` for Vite, Vue, vue-tsc, esbuild and the `@types` packages. `package-lock.json` fixed what was installed, but the ranges still decided what `npm install <pkg>`, `npm update` and `npm audit fix` were allowed to move, and a range does not say which version the project was actually tested with. Node.js was `>=22.12` in `engines` and `22` in every workflow, so CI took whatever 22.x `actions/setup-node` resolved that day, which need not be the version used locally.

The owner wants every version pinned, Node.js and Vite included, so that a version changes only through a reviewed commit.

## Decision

1. **Every dependency is pinned exactly** (`"vite": "8.4.1"`, no `~` or `^`) in the root, `app` and `packages/rules` manifests, and so is every `overrides` entry. The versions are the ones the lockfile already resolved, so nothing installed changed.
2. **`.npmrc` sets `save-exact=true`**, so `npm install <pkg>` writes an exact version as well. A unit test (`test/scripts/dependency-policy.test.ts`) fails on any range.
3. **Node.js is pinned in `.nvmrc`** (22.23.3, the version used locally). Every workflow reads it with `node-version-file: .nvmrc`; `engines.node` repeats it; `.npmrc` sets `engine-strict=true`, so `npm install` and `npm ci` refuse to run on any other Node.js version. The test checks that `.nvmrc` and `engines.node` match and that `@types/node` follows the same major.
4. **The dependency automation writes exact versions.** The upgrade pins each direct dependency to its newest allowed version. The security audit can no longer rely on `npm audit fix` for direct dependencies, which an exact pin does not let it move, so it pins a vulnerable direct dependency to the newest allowed version of its current major itself. Overrides it adds are exact too.
5. **Node.js is upgraded by hand**, by changing `.nvmrc` and `engines.node` in one pull request. The automation does not touch it.

## Consequences

- ✅ The versions CI tests are the versions in the repository, Node.js included; a change to any of them shows up as a diff in a pull request.
- ✅ `npm install <pkg>` cannot quietly add a range.
- ❌ Every developer machine needs exactly the pinned Node.js version (`nvm install` reads `.nvmrc`). Node.js patch releases, security fixes included, arrive only when someone bumps `.nvmrc`.
- ❌ `npm install --before` / `npm update --before` cannot resolve an exact pin published after the 14-day cut-off. While such a pin exists (a recent security fix, or a version pinned by hand), the upgrade refreshes only the dependencies it changed, not the transitive ones, and says so in its report. This clears itself once the pin is older than 14 days.
- Out of scope: the Android side. The Gradle wrapper (8.14.3), the Android Gradle plugin and the AndroidX libraries are already exact versions in `app/android`, and CI does not run Gradle or a JDK (`npm run verify` stops at `cap sync`), so there is no JDK version in CI to pin. The README asks for JDK 21 locally.

## Alternatives considered

- **Keep ranges, rely on the lockfile.** What CI installs is already fixed by `npm ci`, but the ranges keep deciding what tools may move, and Node.js stays unpinned. Rejected: the owner asked for exact pins.
- **Exact `engines.node` without `engine-strict`.** npm would only warn. Rejected: a pin nobody enforces drifts.
- **Let the automation upgrade Node.js too.** Possible later, but Node.js versions are not npm packages and need a different source of release dates. Not needed for a single pinned version.
