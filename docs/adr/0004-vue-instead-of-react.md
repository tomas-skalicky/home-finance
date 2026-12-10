# ADR-0004: Vue instead of React

- **Status:** Accepted
- **Date:** 2026-12-02
- **Supersedes:** the choice of React in [ADR-0002](0002-react-typescript-capacitor.md). Everything else in ADR-0002 stays: TypeScript, Vite, Capacitor for Android, and one shared rules package for the app and Apps Script.

## Context

ADR-0002 picked React mainly for its portfolio value: React + TypeScript is the most widely used and recognised of the options it compared. However, the owner has more experience with Vue than with React. In a framework they know better, they build faster, make fewer mistakes, and can show deeper skill in the portfolio.

The app was a one-page skeleton when this was decided, so switching cost almost nothing.

Nothing else in the architecture depends on the UI framework:

- **Capacitor** packages any web app as an APK.
- **Google Identity Services, the Android sign-in plugin and Google Picker** are plain JavaScript ([ADR-0003](0003-github-pages-and-google-sign-in-without-server.md)).
- **The shared rules package** is pure TypeScript with no UI.
- **Vite and the GitHub Pages workflow** build Vue the same way: `@vitejs/plugin-vue` supports Vite 8.
- **Czech and Slovak UI:** vue-i18n is the established library for this.

## Decision

- **UI framework:** Vue 3, using single-file components with `<script setup lang="ts">`.
- **Type checking:** `vue-tsc`, which also checks expressions inside templates. It runs before every build, locally and in CI.
- **TypeScript stays on 6.x** (pinned at `6.0.3`, see [ADR-0009](https://github.com/tomas-skalicky/home-finance/blob/38ce36f385119f8ca843e219fc4dcaa4d521685c/docs/adr/0009-exact-version-pins.md)) for now. `vue-tsc` builds on TypeScript's JavaScript API, which TypeScript 7 (the Go-based compiler) no longer provides: with TypeScript 7.0.2, `vue-tsc` 3.3.14 crashes on start (`Package subpath './lib/tsc' is not defined by "exports"`). Upgrade once `vue-tsc` supports TypeScript 7.

## Consequences

- ✅ The owner works in the framework they know best, so features arrive faster and the code shows experienced Vue rather than beginner React.
- ✅ Template expressions are type-checked, not only the script code.
- ✅ A smaller bundle: the skeleton's JavaScript went from about 220 kB to about 65 kB (25 kB gzipped).
- ❌ Less portfolio reach than React, which was ADR-0002's main reason. This is accepted.
- ❌ The project cannot use TypeScript 7 and its faster compiler until `vue-tsc` supports it.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Keep React (ADR-0002) | The owner has more experience with Vue, and the switch was cheapest now, before any real features existed. |
| Vue with TypeScript 7 and no template type checking (`tsc` only) | `tsc` ignores `.vue` files, so most UI code would go unchecked. |
