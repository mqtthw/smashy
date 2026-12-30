// Which link clicks the join window takes over (round 1107): plain clicks on this site's /signin links,
// from any page but /signin itself, keeping the page to come back to.
import { describe, expect, it } from "vitest";
import { joinReason, joinTarget } from "@/lib/joinTarget";

const at = (path: string) => {
  const u = new URL(path, "https://smashy.gg");
  return { href: u.href, origin: u.origin, pathname: u.pathname, search: u.search } as Location;
};

function click(href: string, opts: { target?: string; download?: boolean; mods?: Partial<MouseEvent> } = {}) {
  const a = { href: new URL(href, "https://smashy.gg").href, target: opts.target ?? "", hasAttribute: (n: string) => n === "download" && !!opts.download };
  return {
    defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false,
    ...opts.mods,
    target: { closest: () => a },
  } as unknown as MouseEvent;
}

describe("joinTarget", () => {
  it("takes plain clicks on /signin and keeps the return page", () => {
    expect(joinTarget(click("/signin?next=%2Fhost%2Fnew"), at("/events"))).toBe("/host/new");
    expect(joinTarget(click("/signin"), at("/players/5?tab=sets"))).toBe("/players/5?tab=sets");
  });

  it("comes back to the welcome page from the home page", () => {
    expect(joinTarget(click("/signin"), at("/"))).toBe("/");
  });

  it("drops a return address on another site", () => {
    expect(joinTarget(click("/signin?next=%2F%2Fevil.com"), at("/events"))).toBe("");
  });

  it("leaves new-tab clicks, other links and the sign-in page itself alone", () => {
    expect(joinTarget(click("/signin", { mods: { metaKey: true } }), at("/"))).toBeNull();
    expect(joinTarget(click("/signin", { mods: { button: 1 } }), at("/"))).toBeNull();
    expect(joinTarget(click("/signin", { target: "_blank" }), at("/"))).toBeNull();
    expect(joinTarget(click("/events"), at("/"))).toBeNull();
    expect(joinTarget(click("https://example.com/signin"), at("/"))).toBeNull();
    expect(joinTarget(click("/signin"), at("/signin"))).toBeNull();
    expect(joinTarget(click("/signin?error=expired"), at("/"))).toBeNull();
  });
});

describe("joinReason", () => {
  it("says why to join, matched to what they were doing", () => {
    expect(joinReason("/link/startgg")).toBe("signin.why.claim");
    expect(joinReason("/host/new")).toBe("signin.why.host");
    expect(joinReason("/host/8d2f/player/marco")).toBe("signin.why.result");
    expect(joinReason("/players/1000?tab=sets")).toBe("signin.why.follow");
    expect(joinReason("/replays")).toBe("signin.why.replays");
    expect(joinReason("/arcade/kill")).toBe("signin.why.arcade");
  });

  it("keeps the general line everywhere else", () => {
    for (const p of ["", null, undefined, "/", "/players/compare", "/hosting", "/events"]) expect(joinReason(p)).toBe("signin.intro");
  });
});
