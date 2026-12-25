// Round 1600: the guest Feed's kept copies (For You's first page, the newest posts) failing to load is one warning in
// the log, not an error thrown inside the kept answer; the callers still get an error, so the home page falls back
// exactly as before.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

const db = vi.hoisted(() => {
  const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 8 s", details: "", hint: "", code: "" };
  const state = { fails: false };
  return {
    state,
    // Database errors arrive as plain objects, not Errors.
    forYou: vi.fn(async (...args: unknown[]) => {
      void args;
      if (state.fails) throw TIMEOUT;
      return { entries: [], hasMore: false };
    }),
    newest: vi.fn(async (...args: unknown[]) => {
      void args;
      if (state.fails) throw TIMEOUT;
      return { entries: [], hasMore: true };
    }),
  };
});
const { forYou, newest } = db;
const threads = vi.hoisted(() => vi.fn());
vi.mock("@/lib/posts", () => ({ getForYouFeed: db.forYou, getFeed: db.newest, getThreads: threads }));

import { getGuestForYouFeed, getGuestHotThreads, getGuestNewestFeed } from "@/lib/guestFeed";

afterEach(() => {
  db.state.fails = false;
  forYou.mockClear();
  newest.mockClear();
  vi.restoreAllMocks();
});

describe("the guest Feed's kept copies", () => {
  it("For You: warns once, logs no error, and still fails for the caller", async () => {
    db.state.fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getGuestForYouFeed("ultimate", "texas")).rejects.toThrow("Guest For You feed unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("newest posts: warns once, logs no error, and still fails for the caller", async () => {
    db.state.fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getGuestNewestFeed(undefined)).rejects.toThrow("Guest newest feed unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("Discussions' whole board (round 1654): read as a guest, and a failure warns once and still fails for the caller", async () => {
    threads.mockResolvedValueOnce({ posts: [], hasMore: false });
    await expect(getGuestHotThreads()).resolves.toEqual({ posts: [], hasMore: false });
    expect(threads).toHaveBeenCalledWith({ sort: "hot", userId: null });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    threads.mockRejectedValueOnce({ message: "AbortError: TimeoutError" });
    await expect(getGuestHotThreads()).rejects.toThrow("Guest discussions unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("answers the feed as a guest when the reads work", async () => {
    await expect(getGuestForYouFeed("melee", null)).resolves.toEqual({ entries: [], hasMore: false });
    expect(forYou).toHaveBeenCalledWith({ game: "melee", page: 0, userId: null, region: null });
    await expect(getGuestNewestFeed("melee")).resolves.toEqual({ entries: [], hasMore: true });
    expect(newest).toHaveBeenCalledWith({ game: "melee", userId: null });
  });
});
