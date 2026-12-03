import { describe, expect, it } from "vitest";
import { canDeleteListItem, listItemIssue } from "./lists";

// covers: SCN-LISTS-EDIT
describe("list items", () => {
  const items = ["Nájemné", "Služby", "Vyúčtování"];

  it("refuses empty and repeated items, ignoring case and spaces", () => {
    expect(listItemIssue(items, "Kauce")).toBeNull();
    expect(listItemIssue(items, "  ")).toBe("empty");
    expect(listItemIssue(items, " služby ")).toBe("duplicate");
  });

  it("lets an item be renamed to itself, in another case", () => {
    expect(listItemIssue(items, "SLUŽBY", 1)).toBeNull();
    expect(listItemIssue(items, "Nájemné", 1)).toBe("duplicate");
  });

  it("keeps at least one item in a list", () => {
    expect(canDeleteListItem(items)).toBe(true);
    expect(canDeleteListItem(["Nájemné"])).toBe(false);
  });
});
