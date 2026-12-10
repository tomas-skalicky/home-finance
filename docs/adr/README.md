# Architecture Decision Records

Decisions that are costly to reverse ([principles](../principles.md), rule 5). The ADRs this repository had for decisions a later pull request can change cheaply (0006–0026) were removed when rule 5 was narrowed; their reasons moved into the living docs, and the files are in the git history (`git log --diff-filter=D -- docs/adr`). That cleanup is the only exception to "never rewritten".

| # | Decision | Status |
|---|---|---|
| [0001](0001-public-repository-data-only-in-google-sheets.md) | Public repository, data only in Google Sheets | Accepted; pasting IDs amended by 0003 |
| [0002](0002-react-typescript-capacitor.md) | React + TypeScript + Capacitor for the application | Accepted; React superseded by 0004 |
| [0003](0003-github-pages-and-google-sign-in-without-server.md) | GitHub Pages hosting and Google sign-in without a server | Accepted; Android picking amended by 0005 |
| [0004](0004-vue-instead-of-react.md) | Vue instead of React | Accepted |
| [0005](0005-android-picks-spreadsheets-in-the-browser.md) | The Android app picks spreadsheets in the phone's browser | Accepted |
