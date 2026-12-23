import { describe, expect, it, vi } from "vitest";
import { attempt } from "@/components/host/attempt";
import { mergeLineup } from "@/components/host/lineup";

const p = (userId: string, checkedIn = false) => ({ userId, checkedIn });

describe("mergeLineup", () => {
  it("keeps the TO's order, takes the new check-ins, adds newcomers last and drops who left", () => {
    expect(mergeLineup([p("c"), p("a"), p("b")], [p("a", true), p("c"), p("d")])).toEqual([p("c"), p("a", true), p("d")]);
  });
});

describe("attempt", () => {
  it("passes results through, and an empty answer is a success", async () => {
    expect(await attempt(async () => ({ error: "No" }), "offline")).toEqual({ error: "No" });
    expect(await attempt(async () => {}, "offline")).toEqual({});
  });
  it("turns a dropped connection into an error", async () => {
    expect(await attempt(vi.fn().mockRejectedValue(new TypeError("Failed to fetch")), "offline")).toEqual({ error: "offline" });
  });
  it("lets a redirect through", async () => {
    const redirect = Object.assign(new Error("r"), { digest: "NEXT_REDIRECT;push;/signin;307;" });
    await expect(attempt(vi.fn().mockRejectedValue(redirect), "offline")).rejects.toBe(redirect);
  });
});
