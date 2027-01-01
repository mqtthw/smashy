// Joining one question at a time (round 1628): the order of the steps, where people land after, and the tags and
// handles made up for them.
import { describe, expect, it } from "vitest";
import { contactInfoReason } from "@/lib/guardrails";
import { cleanTag, handleProblem, tagProblem } from "@/lib/handles";
import { handleIdeas, tagIdea } from "@/lib/tagIdeas";
import { picksFrom, WELCOME_STEPS, WELCOME_TOTAL, readStep, stepAfter, stepNumber, worthReturningTo } from "@/lib/welcomeSteps";

describe("the steps", () => {
  it("run from the tag to done, each counted once", () => {
    const seen: string[] = [];
    for (let s = stepAfter("tag"); s !== "done"; s = stepAfter(s)) seen.push(s);
    expect(seen).toEqual([...WELCOME_STEPS]);
    expect(stepNumber("tag")).toBe(1);
    expect(stepNumber(WELCOME_STEPS[WELCOME_STEPS.length - 1])).toBe(WELCOME_TOTAL);
  });
  it("reads only real steps from the address", () => {
    expect(readStep("play")).toBe("play");
    expect(readStep("done")).toBe("done");
    for (const bad of ["tag", "", "x", undefined, null, ["play"]]) expect(readStep(bad)).toBeNull();
  });
  it("goes back to what someone was doing, but not just to the home page or their own profile", () => {
    for (const p of ["/host/new", "/players/1000?tab=sets", "/profiles", "/link/startgg"]) expect(worthReturningTo(p)).toBe(p);
    for (const p of ["/", "/start", "/start?main=melee.fox", "/?game=melee", "/profile", "/profile#startgg", null]) expect(worthReturningTo(p)).toBeNull();
  });
});

describe("made-up names", () => {
  it("every tag it can suggest is allowed, and so is its handle", () => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
      let n = 0;
      const tag = tagIdea(() => ((n++ ? j : i) + 0.5) / 16);
      expect(tagProblem(cleanTag(tag)), tag).toBeNull();
      expect(contactInfoReason(tag), tag).toBeNull();
      expect(handleIdeas(tag)[0]).toBe(tag.toLowerCase());
    }
  });
  it("always has an allowed handle, the tag's own first", () => {
    expect(handleIdeas("Mang0")[0]).toBe("mang0");
    for (const tag of ["Mang0", "マンゴー", "🔥", "Al", "mod", "admin", "x".repeat(30), "C9.Mang0 Fox"]) {
      const ideas = handleIdeas(tag);
      expect(ideas.length, tag).toBeGreaterThan(1);
      for (const h of ideas) expect(handleProblem(h), h).toBeNull();
    }
    expect(handleIdeas("マンゴー")[0]).toMatch(/^player\d{5}$/);
  });
});

describe("picks from the page they joined from (round 1698)", () => {
  it("knows a character's page, its Join button and a game's page", () => {
    const fox = { games: ["melee"], mains: [{ game: "melee", character: "fox" }] };
    expect(picksFrom("/games/melee/fox")).toMatchObject(fox);
    expect(picksFrom("/start?main=melee.fox")).toMatchObject(fox);
    expect(picksFrom("/start?main=ultimate.mr-game-and-watch").games).toEqual(["ultimate"]);
    expect(picksFrom("/games/ultimate")).toEqual({ games: ["ultimate"], mains: [] });
  });
  it("picks nothing it isn't sure of", () => {
    for (const p of [null, "/", "/start", "/start?main=chess.queen", "/events/melee", "/games/melee/fox/vs/marth"]) expect(picksFrom(p)).toEqual({ games: [], mains: [] });
    expect(picksFrom("/start?main=melee.steve").mains).toEqual([]);
  });
});
