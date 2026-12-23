// X's tweet data failing to answer (tweets.ts), e.g. "getaddrinfo ENOTFOUND cdn.syndication.twimg.com", is one warning
// in the log, not an error thrown inside the kept answer; callers still get the same failure (round 1617).
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { getTweetCard } from "@/lib/tweets";

const tweet = { __typename: "Tweet", id_str: "2131929439638315422", text: "hi", user: { name: "Smashy", screen_name: "smashy" } };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tweet cards when X can't be reached", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getTweetCard("2131929439638315422")).rejects.toThrow("X tweet data unreadable: fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("an unexpected answer or a server error fails the same way", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("oops", { status: 500 }));
    await expect(getTweetCard("2131929439638315422")).rejects.toThrow("X tweet data unreadable: X tweet data: 500");
    vi.stubGlobal("fetch", async () => Response.json({ __typename: "Something" }));
    await expect(getTweetCard("2131929439638315422")).rejects.toThrow("X tweet data: unexpected answer");
  });

  it("answers the card, or null for a gone or hidden tweet", async () => {
    vi.stubGlobal("fetch", async () => Response.json(tweet));
    expect((await getTweetCard("2131929439638315422"))?.handle).toBe("smashy");
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await getTweetCard("2131929439638315422")).toBeNull();
    vi.stubGlobal("fetch", async () => Response.json({ __typename: "TweetTombstone" }));
    expect(await getTweetCard("2131929439638315422")).toBeNull();
  });
});
