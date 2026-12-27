// Round 1670: members' older videos stay out of Reels until the database plan's new month, then come back and are moved.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OLD_VIDEOS_HELD_UNTIL, reelVideoWindow } from "@/lib/oldVideos";

vi.mock("server-only", () => ({}));
const DAY = 86_400_000;
const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const shows = (posted: string, now: string, old: boolean) => {
  const w = reelVideoWindow(day(now));
  return day(posted) > w.since && !(old && w.holdOld);
};

describe("reelVideoWindow", () => {
  it("leaves older videos out until January 8, and keeps showing new ones", () => {
    expect(shows("2026-12-11", "2026-12-28", true)).toBe(false);
    expect(shows("2026-12-20", "2026-12-28", false)).toBe(true);
    expect(shows("2026-12-11", "2027-01-08", true)).toBe(true);
  });
  it("gives back the days they were held", () => {
    expect(shows("2026-12-11", "2027-01-20", true)).toBe(true);
    expect(shows("2026-12-11", "2027-01-24", true)).toBe(false);
    expect(reelVideoWindow(day("2027-03-01")).since).toBe(day("2027-03-01") - 30 * DAY);
  });
});

describe("moveOldVideos", () => {
  const U = "0f8b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
  const paths = ["1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", "2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"].map((v) => `${U}/${v}.mp4`);
  const put = vi.fn(async () => {});
  beforeEach(() => {
    vi.resetModules();
    put.mockReset();
    vi.doMock("@/lib/r2", () => ({ r2On: () => true, r2Has: async () => false, r2Link: async (k: string) => `https://r2/${k}`, r2Put: put }));
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: () => ({
          select: (what: string) =>
            what === "path"
              ? { eq: () => ({ not: () => ({ limit: async () => ({ data: paths.map((path) => ({ path })), error: null }) }) }) }
              : { eq: () => ({ eq: () => ({ limit: async () => ({ data: [{ id: "1" }], error: null }) }) }) },
        }),
      }),
    }));
    vi.stubGlobal("fetch", async () => new Response("video"));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock("@/lib/r2");
    vi.doUnmock("@/lib/supabase/admin");
  });
  it("waits for January 8, then copies each one", async () => {
    const { moveOldVideos } = await import("@/lib/videoHome");
    expect(await moveOldVideos(OLD_VIDEOS_HELD_UNTIL - 1)).toBe("waiting");
    expect(put).not.toHaveBeenCalled();
    expect(await moveOldVideos(OLD_VIDEOS_HELD_UNTIL)).toEqual({ onR2: 2, of: 2 });
    expect(put).toHaveBeenCalledTimes(2);
  });
  it("stops when R2 fails, without downloading the rest", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    put.mockRejectedValue(new Error("R2 write 500"));
    const { moveOldVideos } = await import("@/lib/videoHome");
    expect(await moveOldVideos(OLD_VIDEOS_HELD_UNTIL)).toEqual({ onR2: 0, of: 2 });
    expect(put).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
