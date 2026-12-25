import { describe, expect, it } from "vitest";
import { dropdownRequest, sameRow } from "./rows";

// covers: SCN-EDIT-ROW, SCN-DELETE-ROW
describe("sameRow", () => {
  it("ignores empty cells at the end and spaces around a value", () => {
    expect(sameRow(["a", "", "b"], ["a ", "", "b", "", " "])).toBe(true);
    expect(sameRow([], ["", undefined])).toBe(true);
    expect(sameRow([1], ["1"])).toBe(true);
  });

  it("sees a changed, moved or missing value", () => {
    expect(sameRow(["a", "b"], ["a", "c"])).toBe(false);
    expect(sameRow(["a", "", "b"], ["a", "b"])).toBe(false);
    expect(sameRow(["a", "b"], ["a"])).toBe(false);
  });
});

// covers: SCN-ADD-ROW
it("a dropdown request names one cell", () => {
  expect(dropdownRequest(5, 10, 2, "seznam").setDataValidation).toMatchObject({
    range: { sheetId: 5, startRowIndex: 9, endRowIndex: 10, startColumnIndex: 2, endColumnIndex: 3 },
    rule: { condition: { values: [{ userEnteredValue: "=seznam" }] }, strict: true },
  });
});
