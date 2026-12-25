import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errorCode } from "../errors";
import { appendRow, getValues } from "./sheets";

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const failure = (status: number) => () => Promise.resolve(answer(status, { error: { message: "no" } }));
const lost = () => Promise.reject(new TypeError("Failed to fetch"));

// covers: SCN-ERRORS
describe("requests to the Sheets API", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", { onLine: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  // The result, or the code of the error, once every pause has passed.
  async function outcome<T>(request: Promise<T>): Promise<T | string> {
    const settled = request.catch((e: unknown) => errorCode(e));
    await vi.runAllTimersAsync();
    return settled;
  }

  it("tries a read again after errors that may pass", async () => {
    fetchMock.mockImplementationOnce(failure(429)).mockImplementationOnce(failure(503)).mockImplementationOnce(lost);
    fetchMock.mockImplementationOnce(() => Promise.resolve(answer(200, { values: [["a"]] })));
    expect(await outcome(getValues("token", "id", "A1"))).toEqual([["a"]]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("gives up after three more tries, and at once after an error that stays", async () => {
    fetchMock.mockImplementation(failure(429));
    expect(await outcome(getValues("token", "id", "A1"))).toBe("quota");
    expect(fetchMock).toHaveBeenCalledTimes(4);
    fetchMock.mockReset();
    fetchMock.mockImplementation(failure(403));
    expect(await outcome(getValues("token", "id", "A1"))).toBe("accessDenied");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never repeats a write, and says when it may have been done", async () => {
    for (const [reply, code] of [
      [failure(429), "quota"],
      [failure(503), "unsureWrite"],
      [lost, "unsureWrite"],
    ] as const) {
      fetchMock.mockReset();
      fetchMock.mockImplementation(reply);
      expect(await outcome(appendRow("token", "id", "List", 1, ["a"]))).toBe(code);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
    // Without a connection nothing was sent.
    vi.stubGlobal("navigator", { onLine: false });
    expect(await outcome(appendRow("token", "id", "List", 1, ["a"]))).toBe("offline");
  });
});
