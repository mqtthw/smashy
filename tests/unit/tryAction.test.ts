import { describe, expect, it } from "vitest";
import { tryAction } from "@/components/play/tryAction";

describe("tryAction (round 1625)", () => {
  it("passes the action's own answer through", async () => {
    expect(await tryAction(async () => ({ error: "Pick a game." }), "offline")).toEqual({ error: "Pick a game." });
    expect(await tryAction(async () => undefined, "offline")).toBeUndefined();
  });
  it("turns a lost connection into an error to show", async () => {
    expect(await tryAction(() => Promise.reject(new TypeError("Failed to fetch")), "offline")).toEqual({ error: "offline" });
  });
  it("lets a redirect to sign in through", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/signin;307;" });
    await expect(tryAction(() => Promise.reject(redirect), "offline")).rejects.toBe(redirect);
  });
});
