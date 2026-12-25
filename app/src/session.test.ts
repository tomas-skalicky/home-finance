import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";

const signIns = vi.hoisted(() => ({ next: 0 }));
vi.mock("./config", () => ({ getGoogleConfig: () => ({ clientId: "client", apiKey: "key", projectNumber: "1" }) }));
vi.mock("./settings", () => ({ loadSavedSpreadsheet: () => ({ id: "sheet", name: "Demo" }), saveSpreadsheet: () => {} }));
vi.mock("./google/auth", () => ({
  preloadSignIn: () => Promise.resolve(),
  requestAccessToken: () => Promise.resolve({ value: `token-${++signIns.next}`, expiresAt: new Date(0) }),
  revokeAccessToken: () => Promise.resolve(),
}));

// A fresh session per test: its state lives in the module.
async function freshSession() {
  vi.resetModules();
  signIns.next = 0;
  const module = await import("./session");
  const { SheetsApiError: ApiError } = await import("./google/sheets");
  return { ...module, session: module.useSession(), rejected: () => Promise.reject(new ApiError(401, "Invalid credentials")) };
}

// covers: SCN-SESSION-EXPIRED
describe("expired sign-in", () => {
  let fresh: Awaited<ReturnType<typeof freshSession>>;
  beforeEach(async () => {
    fresh = await freshSession();
    await fresh.session.signIn();
  });

  it("keeps the views open until the next sign-in, and says why nothing works", async () => {
    const { session, rejected } = fresh;
    await session.run(() => session.withToken(rejected));
    expect([session.ready.value, session.expired.value, session.showData.value]).toEqual([false, true, true]);
    expect(session.error.value).toEqual({ key: "errors.sessionExpired" });
    // Trying again without signing in says the same.
    await session.run(() => session.withToken(() => Promise.resolve()));
    expect(session.error.value).toEqual({ key: "errors.sessionExpired" });
    await session.signIn();
    expect([session.ready.value, session.expired.value, session.error.value]).toEqual([true, false, null]);
  });

  it("closes the views when the owner signs out", async () => {
    const { session } = fresh;
    await session.signOut();
    expect([session.expired.value, session.showData.value]).toEqual([false, false]);
  });

  it("does not end a new sign-in when a call with the old token is rejected late", async () => {
    const { session, rejected } = fresh;
    let reject = () => {};
    const late = session.run(() => session.withToken(() => new Promise<void>((resolve) => (reject = resolve)).then(rejected)));
    await session.run(() => session.withToken(rejected));
    await session.signIn();
    reject();
    await late;
    expect([session.ready.value, session.expired.value]).toEqual([true, false]);
  });

  it("loads again after the new sign-in only what was left unfinished, and not under an open form", async () => {
    const { session, rejected, useReloadAfterSignIn } = fresh;
    const load = vi.fn();
    const formOpen = ref(false);
    const scope = effectScope();
    const stale = scope.run(() => useReloadAfterSignIn(load, () => formOpen.value))!;
    const expireAndSignIn = async () => {
      await session.run(() => session.withToken(rejected));
      await nextTick();
      await session.signIn();
      await nextTick();
    };
    await expireAndSignIn();
    expect(load).not.toHaveBeenCalled();
    stale.value = true;
    formOpen.value = true;
    await expireAndSignIn();
    expect(load).not.toHaveBeenCalled();
    formOpen.value = false;
    await expireAndSignIn();
    expect(load).toHaveBeenCalledTimes(1);
    scope.stop();
  });
});

describe("busy", () => {
  it("lasts until the last of several actions ends", async () => {
    const { session } = await freshSession();
    let finish = () => {};
    const slow = session.run(() => new Promise<void>((resolve) => (finish = resolve)));
    await session.run(() => Promise.resolve());
    expect(session.busy.value).toBe(true);
    finish();
    await slow;
    expect(session.busy.value).toBe(false);
  });
});
