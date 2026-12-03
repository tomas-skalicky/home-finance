import { describe, expect, it } from "vitest";
import cs from "./cs";
import sk from "./sk";
import { slavicPlural } from "./plural";

function keys(value: object, prefix = ""): string[] {
  return Object.entries(value).flatMap(([k, v]) => (typeof v === "object" ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

// covers: SCN-LANGUAGE
describe("translations", () => {
  it("Czech and Slovak have the same keys", () => {
    expect(keys(sk).sort()).toEqual(keys(cs).sort());
  });

  it.each([
    [0, 0],
    [1, 1],
    [2, 2],
    [4, 2],
    [5, 3],
    [11, 3],
    [22, 3],
  ])("plural form for %i is %i", (n, form) => {
    expect(slavicPlural(n, 4)).toBe(form);
  });
});
