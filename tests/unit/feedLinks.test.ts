import { describe, expect, it } from "vitest";
import { newThreadPath } from "@/components/discuss/newThreadPath";
import { newestHref } from "@/components/feed/newestHref";
import { safeReturnPath } from "@/lib/returnTo";

describe("newestHref (a guest's \"1 new post\" button)", () => {
  const now = Date.parse("2026-12-24T12:00:00.000Z");
  const before = (href: string) => new URL(href, "https://x.test").searchParams.get("before");
  it("lists everything up to now, in the game tab they're on", () => {
    expect(newestHref(undefined, null, now)).toBe("/?before=2026-12-24T12%3A00%3A00.000Z");
    expect(newestHref("melee", "2026-12-24T11:59:00.000Z", now)).toBe("/?game=melee&before=2026-12-24T12%3A00%3A00.000Z");
  });
  it("still includes the new post when the visitor's clock is behind", () => {
    expect(before(newestHref(undefined, "2026-12-24T12:05:00.123456+00:00", now))).toBe("2026-12-24T12:05:01.123Z");
  });
});

describe("newThreadPath", () => {
  it("keeps the choices made, and sign-in accepts it as the way back", () => {
    const path = newThreadPath({ game: "melee", character: "fox", vs: "", flair: "newplayer" });
    expect(path).toBe("/discuss/new?game=melee&character=fox&flair=newplayer");
    expect(safeReturnPath(path)).toBe(path);
    expect(newThreadPath({ game: "", character: "", vs: "", flair: "" })).toBe("/discuss/new");
  });
});
