// Items of the dropdown lists in "Seznamy" (LISTS). The app adds, renames and deletes items; these
// rules decide what is allowed, so a list never gets an empty or a repeated item, and never loses
// its last item (a named range cannot be empty). Every list is kept in alphabetical order.
import { normalizeHeader } from "./columns";

export type ListItemIssue = "empty" | "duplicate";

// What is wrong with `value` as an item of `items`; `ownIndex` is the item being renamed.
export function listItemIssue(items: readonly string[], value: unknown, ownIndex: number | null = null): ListItemIssue | null {
  const text = normalizeHeader(value);
  if (text === "") return "empty";
  const lower = text.toLocaleLowerCase("cs");
  if (items.some((item, i) => i !== ownIndex && normalizeHeader(item).toLocaleLowerCase("cs") === lower)) return "duplicate";
  return null;
}

export function canDeleteListItem(items: readonly string[]): boolean {
  return items.length > 1;
}

// Czech alphabetical order ("ch" after "h", "č" after "c"), ignoring case; numbers inside the text
// by their value, so "Byt 2" comes before "Byt 10". Items equal but for case keep a fixed order.
const collator = new Intl.Collator("cs", { sensitivity: "base", numeric: true });

export function compareListItems(a: string, b: string): number {
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}

// The items in ascending alphabetical order, trimmed, without empty ones.
export function sortListItems(items: readonly string[]): string[] {
  return items
    .map((item) => item.trim())
    .filter((item) => item !== "")
    .sort(compareListItems);
}
