import { describe, expect, it } from "vitest";
import { AppError, ERROR_CODES, SheetsApiError, describeError, errorCode, signInError } from "./errors";
import cs from "./i18n/cs";

// covers: SCN-ERRORS
describe("errors", () => {
  it("has a text for every code", () => {
    expect(Object.keys(cs.errors.code).sort()).toEqual([...ERROR_CODES].sort());
  });

  it("tells Google's answers apart, and an uncertain write from a failed read", () => {
    const codes = [400, 403, 404, 429, 500, 503].map((status) => errorCode(new SheetsApiError(status, "")));
    expect(codes).toEqual(["unexpected", "accessDenied", "notFound", "quota", "googleDown", "googleDown"]);
    expect(errorCode(new SheetsApiError(503, "", true))).toBe("unsureWrite");
    expect(errorCode(new SheetsApiError(429, "", true))).toBe("quota");
  });

  it("keeps the technical text as details", () => {
    expect(describeError(new AppError("offline", "Failed to fetch"))).toEqual({ key: "errors.code.offline", details: "Failed to fetch" });
    expect(describeError("odd")).toEqual({ key: "errors.code.unexpected", details: "odd" });
  });

  it("tells the ways a sign-in ends without a token", () => {
    expect(["popup_closed", "popup_failed_to_open", "access_denied", "unknown"].map((e) => signInError(e).code)).toEqual([
      "popupClosed",
      "popupBlocked",
      "signInDenied",
      "signInFailed",
    ]);
  });
});
