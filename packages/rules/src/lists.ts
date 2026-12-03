// Items of the dropdown lists in "Seznamy" (LISTS). The app adds, renames and deletes items; these
// rules decide what is allowed, so a list never gets an empty or a repeated item, and never loses
// its last item (a named range cannot be empty).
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
