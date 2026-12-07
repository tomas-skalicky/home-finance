# ADR-0012: Rejected alert proposals in the alert definitions sheet

- **Status:** Accepted
- **Date:** 2026-12-07
- **Amends:** [ADR-0006](0006-overdue-receivable-alerts.md), what the sheet "Upozornění" holds and which items are proposed
- **Amended by:** [ADR-0014](0014-overdue-alert-as-a-template-flag.md): approved alerts live on the receivable templates; "Upozornění" keeps only the rejected proposals (and old definitions until they are migrated)

## Context

[ADR-0006](0006-overdue-receivable-alerts.md) has the app propose alert definitions and the owner confirm them. Proposals that the owner does not want stayed on the page for good: every recurring series and every tenant with a receivable got a proposal again on each visit, on every device, and there was no way to say "not this one". The owner wants to reject a proposal, see the rejected ones on the same page, and never get a new proposal for an item (tenant and receivable type) that is already approved, pending or rejected.

- A rejection must survive a reload and other devices, so it is stored in the spreadsheet: the app has no server ([ADR-0003](0003-github-pages-and-google-sign-in-without-server.md)) and data lives only in Google Sheets ([ADR-0001](0001-public-repository-data-only-in-google-sheets.md)).
- Columns are found by header text, so the owner may move columns or add new ones.
- [ADR-0010](0010-tenant-emails-in-alert-definitions.md) made a new required column stop the daily check until the owner adds it. That suited a column without which drafts would silently stop; it does not suit a column that only marks rejections.

## Decision

1. **A rejected proposal is a row of "Upozornění"** with the proposal's values, "Aktivní" "ne", and the new column **"Stav"** set to **"zamítnuto"**. Pending proposals are not stored; they are computed in the browser as before. Approved definitions are the rows whose "Stav" is empty (any value other than "zamítnuto").
2. **"Stav" is optional.** A sheet without it works as before, and every row is an approved definition. A new sheet gets "Stav" at the end of its header row. When the owner rejects the first proposal in an older sheet, the app adds "Stav" at the end of its header row. Nothing needs migrating.
3. **Items are matched by tenant and receivable type**, as the duplicate check does. An item that is approved or rejected is never proposed; a tenant with an approved or rejected item gets no "starting point" proposal; each pending item is proposed once. The form refuses to add a rejected item, and says it is rejected rather than a duplicate.
4. **The daily check never sees a rejected row.** `readDefinitions` returns approved definitions and rejected proposals separately, and Apps Script checks only the definitions. Writing "Aktivní" "ne" as well means an Apps Script deployed before this change also skips the row.
5. **Restoring deletes the row**, after checking it still holds the same item, as deleting a definition does. The item is then proposed again.

## Consequences

- ✅ Rejections are kept with the definitions, in the sheet the owner already knows, and can be read or undone there (clear "Stav", or delete the row).
- ✅ No migration: older sheets keep working, and the daily check does not stop.
- ✅ One sheet holds every decided item, so "approved or rejected" is one lookup by tenant and type.
- ❌ "Upozornění" now holds rows that are not alerts. Someone reading the sheet must look at "Stav"; the "Aktivní" "ne" on those rows helps.
- ❌ A rejection is per tenant and type, not per amount or due day: if the rent changes, the item is still rejected until the owner restores it.
- ❌ A tenant with only a rejected item gets no "starting point" for another receivable type; a recurring series of another type is still proposed, and the owner can add any other alert by hand.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| A separate sheet "Zamítnuté návrhy" | One more sheet for two values per row, and the approved/rejected check would read two sheets. |
| Save a rejected proposal as an inactive definition ("Aktivní" "ne") | A switched-off alert and a rejected proposal would look the same; the owner wants them listed apart. |
| A required "Stav" column | Like "E-mail nájemce" in [ADR-0010](0010-tenant-emails-in-alert-definitions.md), it would stop the daily check until every sheet is migrated, for a column that only marks rejections. |
| Remember rejections in the browser (local storage) | Lost on another device or after clearing the browser; the owner wants them everywhere. |
| Script Properties | Invisible and not editable for the owner ([ADR-0006](0006-overdue-receivable-alerts.md) rejected them for definitions). |
