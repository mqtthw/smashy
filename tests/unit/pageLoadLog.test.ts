// Set and bracket pages: which caught load failures are logged (round 1545); how background refreshes log (round 1548).
import { describe, expect, it } from "vitest";
import { isDbTimeout, isStartggBusy, logFailure, shouldLogLoadFailure } from "@/lib/pageLoadLog";

describe("shouldLogLoadFailure", () => {
  it("skips start.gg's busy answer, both kinds", () => {
    expect(shouldLogLoadFailure(new Error("start.gg is busy right now (rate limited): too many requests waiting"))).toBe(false);
    expect(shouldLogLoadFailure(new Error("start.gg is busy right now (rate limited): Rate limit exceeded - api-token"))).toBe(false);
  });

  it("skips start.gg's busy answer passed on by a kept answer under its own name (round 1687)", () => {
    expect(shouldLogLoadFailure(new Error("start.gg event unreadable: start.gg is busy right now (rate limited): too many requests waiting"))).toBe(false);
    expect(shouldLogLoadFailure(new Error("start.gg top 8 unreadable: start.gg is busy right now (rate limited): Rate limit exceeded"))).toBe(false);
    expect(logFailure(new Error("start.gg event unreadable: start.gg is busy right now (rate limited): too many requests waiting"))).toBe(console.warn);
    // Only the busy answer itself: another failure that happens to mention it later on still counts.
    expect(shouldLogLoadFailure(new Error("start.gg event unreadable: start.gg didn't answer within 15 seconds (E)"))).toBe(true);
    expect(isStartggBusy(new Error("not start.gg is busy right now"))).toBe(false);
  });

  it("skips the hidden copy of an error Next.js already logged", () => {
    const e = Object.assign(
      new Error("An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details."),
      { digest: "1049392775" },
    );
    expect(shouldLogLoadFailure(e)).toBe(false);
  });

  it("skips Next.js stopping a background page build", () => {
    expect(shouldLogLoadFailure(Object.assign(new Error("whatever"), { digest: "HANGING_PROMISE_REJECTION" }))).toBe(false);
  });

  it("logs everything else", () => {
    expect(shouldLogLoadFailure(new Error("start.gg didn't answer within 15 seconds (One)"))).toBe(true);
    expect(shouldLogLoadFailure(new Error("start.gg request failed: HTTP 502 (Bracket)"))).toBe(true);
    expect(shouldLogLoadFailure("odd")).toBe(true);
    expect(shouldLogLoadFailure(null)).toBe(true);
    expect(shouldLogLoadFailure(undefined)).toBe(true);
  });
});

describe("logFailure", () => {
  it("warns for start.gg's busy answer, both kinds", () => {
    expect(isStartggBusy(new Error("start.gg is busy right now (rate limited): too many requests waiting"))).toBe(true);
    expect(logFailure(new Error("start.gg is busy right now (rate limited): Rate limit exceeded - api-token"))).toBe(console.warn);
  });

  it("errors for everything else", () => {
    expect(isStartggBusy(new Error("start.gg didn't answer within 15 seconds (Winners)"))).toBe(false);
    expect(logFailure(new Error("Lunar answered 500"))).toBe(console.error);
    expect(logFailure(null)).toBe(console.error);
  });
});

describe("isDbTimeout (round 1551)", () => {
  it("knows Supabase's timeout objects, Smashy's time limits and Postgres's statement timeout", () => {
    expect(isDbTimeout({ message: "TimeoutError: The operation was aborted due to timeout", details: "", hint: "", code: "" })).toBe(true);
    expect(isDbTimeout({ message: "AbortError: TimeoutError: the database took longer than 8 s", code: "" })).toBe(true);
    expect(isDbTimeout(new DOMException("The operation was aborted due to timeout", "TimeoutError"))).toBe(true);
    expect(isDbTimeout({ code: "57014", message: "canceling statement due to statement timeout" })).toBe(true);
  });

  it("leaves every other failure alone", () => {
    expect(isDbTimeout({ code: "23505", message: "duplicate key value violates unique constraint" })).toBe(false);
    expect(isDbTimeout(new Error("permission denied for table startgg_players"))).toBe(false);
    expect(isDbTimeout(new Error("start.gg didn't answer within 15 seconds (One)"))).toBe(false);
    expect(isDbTimeout(null)).toBe(false);
    expect(isDbTimeout(undefined)).toBe(false);
    expect(isDbTimeout("odd")).toBe(false);
  });
});
