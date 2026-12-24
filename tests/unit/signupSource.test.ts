import { describe, expect, it } from "vitest";
import { areaTotals, campaign, decodeSource, encodeSource, landingArea, landingPath, linkVisit, markShared, referrerHost, sourceFromVisit, sourceLabel, sourceTable, sourceTotals } from "@/lib/signupSource";

describe("where a new player came from", () => {
  it("keeps only the linking site's name, and never Smashy itself", () => {
    expect(referrerHost("https://www.reddit.com/r/smashbros/comments/abc?x=1", "smashy.gg")).toBe("reddit.com");
    expect(referrerHost("https://smashy.gg/events", "smashy.gg")).toBeNull();
    expect(referrerHost("https://www.smashy.gg/", "smashy.gg")).toBeNull();
    expect(referrerHost("http://p2.localhost:3000/", "localhost")).toBeNull();
    expect(referrerHost("", "smashy.gg")).toBeNull();
    expect(referrerHost("not a link", "smashy.gg")).toBeNull();
    expect(referrerHost("android-app://com.reddit.frontpage/", "smashy.gg")).toBe("com.reddit.frontpage");
  });

  it("reads a campaign word from the link and refuses odd ones", () => {
    expect(campaign("?utm_source=Discord")).toBe("discord");
    expect(campaign("?ref=melee-reddit")).toBe("melee-reddit");
    expect(campaign("?utm_source=<script>")).toBeNull();
    expect(campaign("?q=mang0")).toBeNull();
  });

  it("leaves an invite code out of the landing page", () => {
    expect(landingPath("/invite/SMASH-ABCDE")).toBe("/invite");
    expect(landingPath("/players/1000")).toBe("/players/1000");
    expect(landingPath("x")).toBeNull();
  });

  it("survives the cookie round trip, and ignores a cookie that isn't ours", () => {
    const from = sourceFromVisit({ referrer: "https://discord.com/channels/1/2", search: "?utm_source=tx-melee", pathname: "/arcade", host: "smashy.gg", app: "ios" });
    expect(decodeSource(encodeSource(from))).toEqual({ referrer: "discord.com", utm: "tx-melee", landing: "/arcade", app: "ios" });
    expect(decodeSource(encodeSource(sourceFromVisit({ referrer: "", search: "", pathname: "/", host: "smashy.gg", app: null })))).toEqual({ referrer: null, utm: null, landing: "/", app: null });
    expect(decodeSource("hello")).toBeNull();
    expect(decodeSource(encodeURIComponent(JSON.stringify(["EVIL SITE", "a b", "//x", "windows"])))).toEqual({ referrer: null, utm: null, landing: null, app: null });
    expect(decodeSource(undefined)).toBeNull();
  });

  it("names and totals sources for Admin", () => {
    expect(sourceLabel({ referrer: "reddit.com", utm_source: "launch-post", app: null })).toBe("launch-post");
    expect(sourceLabel({ referrer: null, utm_source: null, app: "android" })).toBe("Android app");
    expect(sourceLabel({ referrer: null, utm_source: null, app: null })).toBe("Direct or unknown");
    expect(sourceTotals([
      { referrer: "reddit.com", utm_source: null, app: null },
      { referrer: null, utm_source: null, app: null },
      { referrer: "reddit.com", utm_source: null, app: null },
    ])).toEqual([{ label: "reddit.com", n: 2 }, { label: "Direct or unknown", n: 1 }]);
  });
});

describe("counting visits from links (round 1639)", () => {
  const visit = (referrer: string, search: string, pathname: string) =>
    linkVisit(sourceFromVisit({ referrer, search, pathname, host: "smashy.gg", app: null }), pathname);

  it("counts the word on the link first, then the linking site, and nothing for a direct visit", () => {
    expect(visit("https://www.reddit.com/", "?ref=kill", "/arcade/kill")).toEqual({ source: "kill", area: "/arcade/kill" });
    expect(visit("https://www.bing.com/", "", "/play")).toEqual({ source: "bing.com", area: "/play" });
    expect(visit("", "", "/play")).toBeNull();
    expect(visit("https://smashy.gg/events", "", "/play")).toBeNull();
  });

  it("keeps the area of the site, never whose page it was", () => {
    expect(landingArea("/players/1000")).toBe("/players");
    expect(landingArea("/invite/SMASH-ABCDE")).toBe("/invite");
    expect(landingArea("/")).toBe("/");
    expect(landingArea("/%E3%81%82")).toBe("/");
  });

  it("marks the link in shared text once, keeping a challenge code", () => {
    expect(markShared("Does it kill?\n5/10\nhttps://smashy.gg/arcade/kill")).toBe("Does it kill?\n5/10\nhttps://smashy.gg/arcade/kill?ref=shared");
    expect(markShared("Beat me\nhttps://smashy.gg/arcade/kill?c=abc-1")).toBe("Beat me\nhttps://smashy.gg/arcade/kill?c=abc-1&ref=shared");
    expect(markShared("https://smashy.gg/arcade?ref=x")).toBe("https://smashy.gg/arcade?ref=x");
    expect(markShared("no link")).toBe("no link");
  });

  it("puts visits beside accounts, most visits first", () => {
    const visits = [{ source: "kill", area: "/arcade/kill", visits: 40 }, { source: "bing.com", area: "/play", visits: 5 }, { source: "kill", area: "/", visits: 2 }];
    expect(sourceTable(visits, [{ label: "bing.com", n: 2 }, { label: "Android app", n: 1 }])).toEqual([
      { label: "kill", visits: 42, accounts: 0 },
      { label: "bing.com", visits: 5, accounts: 2 },
      { label: "Android app", visits: 0, accounts: 1 },
    ]);
    expect(areaTotals(visits)[0]).toEqual({ area: "/arcade/kill", n: 40 });
  });
});
