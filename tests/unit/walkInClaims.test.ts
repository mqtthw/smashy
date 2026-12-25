// The "that walk-in is me" line on an event page: who sees it, and which name it offers first.
import { describe, expect, it } from "vitest";
import { claimOffer, sameTag } from "@/lib/walkInClaims";

const walkIns = [
  { id: "g1", tag: "Marco" },
  { id: "g2", tag: "Polo" },
];
const viewer = { walkIns, inEvent: false, runsIt: false, myTag: null as string | null, asked: null as string | null };

describe("the walk-in claim line", () => {
  it("compares names the way the database does: capitals and outside spaces don't count", () => {
    expect(sameTag(" marco ", "MARCO")).toBe(true);
    expect(sameTag("Marco", "Marco2")).toBe(false);
    expect(sameTag("Mar co", "Marco")).toBe(false); // a space inside is a different name
  });

  it("shows to anyone who isn't in the event, signed in or not, when there are walk-ins", () => {
    expect(claimOffer(viewer)).toEqual({ show: true, match: null, asked: null });
    expect(claimOffer({ ...viewer, walkIns: [] }).show).toBe(false);
    expect(claimOffer({ ...viewer, inEvent: true }).show).toBe(false);
  });

  it("offers the walk-in with the viewer's own tag first", () => {
    expect(claimOffer({ ...viewer, myTag: " polo " })).toEqual({ show: true, match: "g2", asked: null });
    expect(claimOffer({ ...viewer, myTag: "Someone" }).match).toBeNull();
    expect(claimOffer({ ...viewer, myTag: "  " }).match).toBeNull();
  });

  it("keeps a request only while that walk-in is still on the list", () => {
    expect(claimOffer({ ...viewer, asked: "g1" }).asked).toBe("g1");
    expect(claimOffer({ ...viewer, asked: "gone" }).asked).toBeNull(); // removed, or it became someone's entry
  });

  it("shows the people running the event only what's about them", () => {
    const host = { ...viewer, runsIt: true };
    expect(claimOffer(host).show).toBe(false);
    expect(claimOffer({ ...host, myTag: "Marco" })).toEqual({ show: true, match: "g1", asked: null });
    expect(claimOffer({ ...host, asked: "g2" }).show).toBe(true);
    expect(claimOffer({ ...host, myTag: "Marco", inEvent: true }).show).toBe(false);
  });
});
