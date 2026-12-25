# Improvement proposals by Claude Opus 5.6

A review of the whole repository on 2026-12-25, at commit `c40f8a8`: code, docs, tests, CI and TODOs. The findings and line numbers are those of that commit. The solutions and the tables of options were added later the same day.

Only open proposals are listed: a pull request that implements one removes it from this file. The others keep their numbers. The removed ones are in the git history of this file.

## The prompt

> Check the whole repo and propose improvements including UX, DX, AI-Experience (guardrails), code quality, TODOs. Be concise, but detailed enough. For each proposal write a reasons, size of the surface of the change, benefits, costs, alternative solutions.

## Summary

| # | Proposal | Area | Size |
|---|---|---|---|
| 13 | [Split the largest views and share helpers](#13-split-the-largest-views-and-share-helpers) | Code quality | L |

**Sizes** are estimates: **S** is up to about 5 files, **M** about 5–15, **L** more.

**In the tables** of options, "recommended" is what is proposed.

## Code quality and DX

### 13. Split the largest views and share helpers

- **Reasons:** `SheetListView.vue` has 716 lines and `AlertsView.vue` 637. The shared helpers (slice 1), the payment and the deletion (slice 2) are done; the proposals section is still inside `AlertsView.vue`.
- **Surface (L, in slices):** shared helpers first (about 6 files), then the payment and deletion logic.
- **Benefits:** safer changes and less for AI to read.
- **Costs:** no visible gain, and conflicts with open branches.

**Solution:** In slices, each its own pull request without a change in behaviour. (1) Shared helpers: the "row unchanged?" check, the dropdown request, the type of `withToken`, `mode` and `wholeNumber`, and header texts taken from `packages/rules`. (2) Payment (`startPay`, `onPaid`) and deletion move from `SheetListView.vue` into composables. (3) The proposals section of `AlertsView.vue` becomes a component. Slices 2 and 3 only after the pull requests that touch these files are merged.

| Option | How it works | For | Against | Verdict |
|---|---|---|---|---|
| Helpers first, then slices | Three or more small pull requests | Each is easy to review; the duplicates go first | The large files shrink slowly | **Recommended** |
| Only when a feature touches the code | No separate work | No conflicts, no extra review | The duplicates stay until then, and fixes have to be made twice | After slice 1 |
| One large refactoring | Everything at once | Done in one go | Hard to review; conflicts with every open branch; the highest risk | Rejected |
| A lint limit on file length | ESLint `max-lines` as a warning | Stops further growth | Fixes nothing; splitting only to satisfy a number | Possible addition |
