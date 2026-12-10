# ADR-0026: A record's operations in a menu; selected records deleted at once, all or nothing

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

A row of "Pohledávky a závazky" carried up to five buttons ("Upravit", "Zopakovat", "Uhrazeno", "Uložit jako šablonu", "Smazat"). They took a wide sticky column on the right, so on a laptop and above all on a phone the table showed few of the record's own columns. The owner also cleans up several rows at a time (duplicates, test rows, a list's obsolete items), and deleting them one by one, each with its confirmation, is slow.

## Decision

1. The operations on one record are items of a menu behind one button with three lines at the end of the record, in every list: records, other sheets, templates, list items, and the alerts' cards. The menu lies over the page (moved to `<body>`), so the scrolling table and the sticky column do not cut it off; it follows its button while the page scrolls and closes once the button leaves the window. It is an ARIA menu button: `aria-haspopup="menu"`, `role="menu"` and `menuitem`, arrow keys, Escape back to the button.
2. Where records are deleted one by one (records, other sheets, templates, items of a list), they can be selected with a checkbox beside the record's number and deleted together after one confirmation that lists them. The alerts are left out: there are few, and deleting one only clears a flag on its template.
3. A deletion of several records is all or nothing: every selected record must still hold what was shown (each template its item; the whole list for "Seznamy"), otherwise nothing is deleted and the list is loaded again. The rows are deleted in one `batchUpdate`, from the bottom up, so each row number still names its row when its turn comes.
4. The selection holds only records the list shows after its search and filters; loading the list again clears it.

## Alternatives considered

- **Buttons in the row, smaller or as icons:** still wide with five operations, and icons alone would need learning.
- **A menu inside the row, positioned absolutely:** cut off by the table's horizontal scrolling and hidden under the sticky cells of the rows below.
- **Deleting the rows that are unchanged and reporting the rest:** the owner chose a set; deleting part of it after the sheet changed underneath is harder to understand and to undo than deleting nothing.
- **One request per row:** a failure in the middle would leave part of the selection deleted, and row numbers shift after each deletion.
- **Keeping the selection across loads:** a row number may name another record after rows were added or deleted elsewhere.

## Consequences

- Every operation on a record takes one click more.
- Tests open the menu first (`rowAction` in `e2e/fixtures.ts`).
- Several records can be deleted with one confirmation; undo is still only the spreadsheet's version history.
