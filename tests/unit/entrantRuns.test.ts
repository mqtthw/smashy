import { describe, expect, it } from "vitest";
import { byPlace, findEntry, findRunPath, runPath, shared, type RunEntry } from "@/lib/entrantRuns";
import { sourceFromVisit } from "@/lib/signupSource";

const walkIn = "3f0c1c1e-6d7c-4b43-9a35-0b7a2f1f0a11";
const team = "a1b2c3d4-6d7c-4b43-9a35-0b7a2f1f0a22";
const member = "77777777-6d7c-4b43-9a35-0b7a2f1f0a33";
const entries: RunEntry[] = [
  { userId: walkIn, tag: "marco", handle: "", placement: 3, guest: true },
  { userId: member, tag: "Rosa", handle: "rosa_t", placement: 1 },
  { userId: team, tag: "Ann / Bo", handle: "", placement: null, guest: true, members: [{ handle: "ann" }, { handle: null }] },
];

describe("each player's own page in a bracket", () => {
  it("uses a member's handle, and the entry's id for a walk-in or a team", () => {
    expect(runPath("ev", { id: member, handle: "rosa_t" })).toBe("/host/ev/player/rosa_t");
    expect(runPath("ev", { id: walkIn, handle: "" })).toBe(`/host/ev/player/${walkIn}`);
  });

  it("finds the entry an address means", () => {
    expect(findEntry(entries, "ROSA_T")?.tag).toBe("Rosa");
    expect(findEntry(entries, walkIn)?.tag).toBe("marco");
    expect(findEntry(entries, "ann")?.tag).toBe("Ann / Bo"); // a teammate's handle
    expect(findEntry(entries, member)).toBeNull(); // a member's account id isn't an address
    expect(findEntry(entries, "")).toBeNull(); // walk-ins have no handle: an empty one matches nobody
  });

  it("lists by place, then name, with people who didn't place last", () => {
    const more: RunEntry[] = [...entries, { userId: "x", tag: "Abe", handle: "abe", placement: 3 }];
    expect(byPlace(more).map((e) => e.tag)).toEqual(["Rosa", "Abe", "marco", "Ann / Bo"]);
    expect(entries[0].tag).toBe("marco"); // the list given is left as it was
  });

  it("marks a shared link so Admin counts what it brings", () => {
    const url = new URL(shared(findRunPath("ev")), "https://smashy.gg");
    expect(sourceFromVisit({ referrer: "", search: url.search, pathname: url.pathname, host: "smashy.gg", app: null }).utm).toBe("result");
  });
});
