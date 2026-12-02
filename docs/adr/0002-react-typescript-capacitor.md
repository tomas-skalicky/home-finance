# ADR-0002: React + TypeScript + Capacitor for the application

- **Status:** Accepted. The choice of React is superseded by [ADR-0004](0004-vue-instead-of-react.md): the app uses Vue. The rest still applies.
- **Date:** 2026-12-02

## Context

Requirements that drive the choice of technology:

1. **Android app**, installed from an APK file (no Google Play).
2. **The same app in a desktop browser.**
3. **Google sign-in and the Google Sheets API** on both platforms. Google Sheets are the only data store ([ADR-0001](0001-public-repository-data-only-in-google-sheets.md)).
4. **Shared rules.** Document numbering, validations and matching between workbooks must run both in the app and in Apps Script. Apps Script runs the daily jobs: overdue alerts, suggested recurring payments, cross-workbook checks, and email drafts to tenants. Ideally there is one implementation of the rules, not two.
5. **User interface in Czech and Slovak.**
6. **Online only, single user.**
7. **Public portfolio piece.** A widely recognised stack is a plus.

## Options evaluated

| | Flutter | React Native + Expo | **React web + Capacitor** | Kotlin / Compose Multiplatform | Apps Script web app |
|---|---|---|---|---|---|
| Language | Dart | TypeScript | **TypeScript** | Kotlin | JavaScript |
| Android APK | ✅ native UI | ✅ native UI | ✅ web view packaged as an APK | ✅ native UI | ❌ browser only |
| Desktop browser | ⚠️ Works, but renders its own pixels: text selection, Ctrl+F, browser translation and first load are weaker than a normal website | ⚠️ Works through react-native-web, but desktop layouts need extra work | ✅ It is a website | ⚠️ The web target was not yet stable at the time of evaluation | ✅ |
| Rules shared with Apps Script | ❌ different language | ✅ | ✅ | ❌ different language | ✅ |
| Google sign-in + Sheets API | ✅ via plugins | ✅ | ✅ on the web; Android needs a native sign-in plugin | ⚠️ fewer ready-made libraries | ✅ built in |
| Portfolio value | Good, mainly for mobile roles | Strong | Strongest overall (React + TypeScript) | Strong for Android roles | Weak |
| Maturity | High | High | High | High on Android, lower on the web | High, but a limited UI |

## Decision

- **App:** React + TypeScript, built with Vite as a web app.
- **Android:** Capacitor packages the same web app as an APK.
- **Shared rules:** a TypeScript package of pure functions (numbering, validations, matching) used by the app and by Apps Script. For Apps Script it is bundled with esbuild and deployed with clasp.

### Why

- The desktop browser is a first-class target, not an afterthought.
- One language across the app and Apps Script. The rules exist once, so the app and the daily jobs cannot drift apart.
- React + TypeScript is the most widely used and recognised of the options.

## Consequences

- ✅ One codebase for Android and the web, and one implementation of the rules.
- ✅ The app can be used in a desktop browser without installing anything.
- ❌ On Android the UI runs in a web view, so it feels less native than Flutter or Kotlin. This is acceptable for a form-heavy, single-user app.
- ❌ Google blocks OAuth sign-in inside embedded web views. On Android the app needs a native sign-in plugin (Credential Manager) through Capacitor. The web uses Google Identity Services. This means two sign-in paths behind one interface.
- ❌ Apps Script's runtime is neither a browser nor Node.js: no `fetch`, no DOM, no npm modules at run time. The shared package must stay free of platform APIs. Access to Sheets, email and HTTP goes through small adapters per platform.
- ❌ Local notifications on Android need a Capacitor plugin. The desktop browser gets none, so Apps Script sends alerts by email as well.
