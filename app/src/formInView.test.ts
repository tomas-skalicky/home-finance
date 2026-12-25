import { describe, expect, it } from "vitest";
import { needsScroll } from "./formInView";

// covers: SCN-FORM-IN-VIEW
describe("needsScroll", () => {
  it("leaves a form alone that starts in the upper half of the window", () => {
    expect(needsScroll(56, 800, 56)).toBe(false);
    expect(needsScroll(400, 800, 56)).toBe(false);
  });

  it("scrolls to a form above the window, under the navigation or far down", () => {
    expect(needsScroll(-411, 720, 56)).toBe(true);
    expect(needsScroll(20, 720, 56)).toBe(true);
    expect(needsScroll(600, 720, 56)).toBe(true);
  });
});
