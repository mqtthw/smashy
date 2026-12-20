import { describe, expect, it } from "vitest";
import { campaign, decodeSource, encodeSource, landingPath, referrerHost, sourceFromVisit, sourceLabel, sourceTotals } from "@/lib/signupSource";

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
