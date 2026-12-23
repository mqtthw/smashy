import { describe, expect, it } from "vitest";
import { isMissingScript, needsFreshLoad } from "@/lib/errorRetry";

describe("Try again on the error page (round 1625)", () => {
  const plain = new Error("database is down");
  it("knows a script file that didn't arrive", () => {
    const chunk = new Error("x");
    chunk.name = "ChunkLoadError";
    expect(isMissingScript(chunk)).toBe(true);
    expect(isMissingScript(new Error("Failed to load chunk /_next/static/chunks/a.js"))).toBe(true);
    expect(isMissingScript(new TypeError("Failed to fetch dynamically imported module: /a.js"))).toBe(true);
    expect(isMissingScript(plain)).toBe(false);
    expect(isMissingScript("ChunkLoadError")).toBe(false);
  });
  it("tries in place first, then loads the page fresh if the same page fails again soon", () => {
    expect(needsFreshLoad(plain, null, "/events", 1000)).toBe(false);
    expect(needsFreshLoad(plain, { path: "/events", at: 1000 }, "/events", 5000)).toBe(true);
    expect(needsFreshLoad(plain, { path: "/play", at: 1000 }, "/events", 5000)).toBe(false);
    expect(needsFreshLoad(plain, { path: "/events", at: 1000 }, "/events", 90_000)).toBe(false);
  });
});
