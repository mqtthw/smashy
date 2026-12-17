// Ultimate guide channels' videos (round 1204): every video is about real Ultimate characters, chapters are clean,
// and search finds both a video by its title and a chapter by its name, at its moment.
import { describe, expect, it } from "vitest";
import { CHARACTERS } from "@/lib/characters";
import { gameGuideLessons, isCounterFor, ultimateGuides } from "@/lib/essentials";
import { searchLibrary } from "@/lib/librarySearch";
import { MELEE_GUIDE_VIDEOS } from "@/lib/meleeGuides.data";
import { MELEE_GUIDE_NOTES } from "@/lib/meleeGuideNotes";
import { ULTIMATE_GUIDE_VIDEOS } from "@/lib/ultimateGuides.data";
import { guideNotes, ULTIMATE_GUIDE_NOTES } from "@/lib/ultimateGuideNotes";

describe("Ultimate guide videos", () => {
  const roster = new Set(CHARACTERS.ultimate.map((c) => c.key));

  it("names only real Ultimate characters, and has videos for most of the cast", () => {
    for (const v of ULTIMATE_GUIDE_VIDEOS) for (const c of v.characters) expect(roster.has(c), `${v.title}: ${c}`).toBe(true);
    const covered = new Set(ULTIMATE_GUIDE_VIDEOS.flatMap((v) => v.characters));
    expect(covered.size).toBeGreaterThan(80);
    expect(new Set(ULTIMATE_GUIDE_VIDEOS.map((v) => v.channel))).toEqual(new Set(["IzAwSmash", "Choctopus", "TravPlay"]));
  });

  it("keeps chapters clean and in order", () => {
    for (const v of ULTIMATE_GUIDE_VIDEOS) {
      v.items.forEach(([at, name], i) => {
        expect(name, v.title).not.toMatch(/https?:|youtu|^(intro|outro|patreon|subscribe)/i);
        if (i) expect(at, `${v.title}: ${name}`).toBeGreaterThanOrEqual(v.items[i - 1][0]);
      });
    }
  });

  it("lists how-to-play guides first, and nothing for other games", () => {
    const fox = ultimateGuides("ultimate", "fox");
    expect(fox[0].channel).toBe("IzAwSmash");
    expect(fox.at(-1)!.kind).toBe("counter");
    expect(ultimateGuides("smash4", "fox")).toEqual([]);
    expect(ultimateGuides("melee", "fox").every((v) => v.channel === "SSBM Tutorials")).toBe(true);
  });

  it("finds a video by its title and a chapter by its name", () => {
    expect(searchLibrary("how to beat steve").some((h) => h.character === "steve" && h.link.by === "TravPlay")).toBe(true);
    const loops = searchLibrary("lightning loops").find((h) => h.game === "ultimate" && h.character === "pikachu");
    expect(loops?.link.url).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=8TEYez3_OFk&t=\d+s$/);
    expect(loops?.video).toBe(true);
  });

  // Round 1205: short summaries from the creator's own captions, tied to real chapters and found by search.
  it("ties every summary to a chapter of its video, kept short", () => {
    for (const [id, notes] of [...Object.entries(ULTIMATE_GUIDE_NOTES), ...Object.entries(MELEE_GUIDE_NOTES)]) {
      const v = [...ULTIMATE_GUIDE_VIDEOS, ...MELEE_GUIDE_VIDEOS].find((x) => x.id === id);
      expect(v, id).toBeDefined();
      const notesOf = guideNotes(v!);
      for (const n of notesOf) {
        expect(n.chapter, `${v!.title} at ${n.at}`).not.toBe("");
        expect(n.text.length).toBeLessThan(600);
      }
      expect(notesOf.length).toBe(notes.length);
    }
  });

  // The channels' general videos: on the Ultimate page, off every character page, found by what they teach.
  it("keeps general lessons off character pages and finds them for the game", () => {
    const lessons = gameGuideLessons("ultimate");
    expect(new Set(lessons.map((v) => v.channel))).toEqual(new Set(["IzAwSmash", "Choctopus", "TravPlay"]));
    for (const c of CHARACTERS.ultimate) expect(ultimateGuides("ultimate", c.key).some((v) => lessons.includes(v))).toBe(false);
    const trump = searchLibrary("ledge trump").find((h) => h.game === "ultimate" && h.link.by === "IzAwSmash");
    expect(trump?.character).toBeNull();
    expect(searchLibrary("spike meteor smash").some((h) => h.game === "ultimate" && h.character === null && h.link.by === "Choctopus")).toBe(true);
  });

  it("finds a chapter by what its summary teaches", () => {
    const hit = searchLibrary("pikachu regrab heavyweights").find((h) => h.character === "pikachu");
    expect(hit?.link.title).toMatch(/^Lightning Loops/);
    expect(hit?.note).toMatch(/heavyweights/);
  });
});

// Melee guide channel videos: SSBM Tutorials' character videos, on real Melee characters, with matchup guides on both pages.
describe("Melee guide videos", () => {
  const roster = new Set(CHARACTERS.melee.map((c) => c.key));

  it("names only real Melee characters, with no video listed twice", () => {
    for (const v of MELEE_GUIDE_VIDEOS) for (const c of [...v.characters, ...(v.against ?? [])]) expect(roster.has(c), `${v.title}: ${c}`).toBe(true);
    expect(new Set(MELEE_GUIDE_VIDEOS.map((v) => v.id)).size).toBe(MELEE_GUIDE_VIDEOS.length);
    expect(MELEE_GUIDE_VIDEOS.length).toBeGreaterThan(100);
  });

  it("shows a matchup guide as how to play one side and how to play against the other", () => {
    const falcoMarth = MELEE_GUIDE_VIDEOS.find((v) => v.id === "VqEgr8NyeSU")!;
    expect(ultimateGuides("melee", "falco")).toContain(falcoMarth);
    expect(ultimateGuides("melee", "marth")).toContain(falcoMarth);
    expect(isCounterFor(falcoMarth, "falco")).toBe(false);
    expect(isCounterFor(falcoMarth, "marth")).toBe(true);
    // How-to-play videos come before how-to-beat ones.
    const marth = ultimateGuides("melee", "marth");
    expect(marth.findIndex((v) => isCounterFor(v, "marth"))).toBeGreaterThan(marth.findIndex((v) => !isCounterFor(v, "marth")));
  });

  it("finds a Melee guide video by its title", () => {
    expect(searchLibrary("how to beat fox").some((h) => h.game === "melee" && h.character === "fox" && h.link.by === "SSBM Tutorials")).toBe(true);
  });

  // Round 1231: game-wide lessons name no character, show on the Melee page, and are found by search for the game.
  it("keeps game-wide lessons off character pages and finds them for the game", () => {
    const lessons = gameGuideLessons("melee");
    expect(lessons.length).toBeGreaterThan(50);
    expect(gameGuideLessons("pplus")).toEqual([]);
    for (const c of CHARACTERS.melee) expect(ultimateGuides("melee", c.key).some((v) => lessons.includes(v))).toBe(false);
    const wallTech = searchLibrary("wall tech").find((h) => h.game === "melee" && h.link.by === "SSBM Tutorials");
    expect(wallTech?.character).toBeNull();
    expect(searchLibrary("ledge stalling intangibility").some((h) => h.character === null && h.note?.includes("intangib"))).toBe(true);
  });
});

// Round 1239: Cali Crab's P+ techniques video, one part per character, on that character's page at its moment.
describe("P+ guide video", () => {
  it("gives every P+ character their own part of the video, and nothing on the game page", () => {
    const roster = CHARACTERS.pplus.map((c) => c.key);
    for (const c of roster) {
      const vids = ultimateGuides("pplus", c);
      // Round 1240: then Project M Nexus's top-player video, after the how-to.
      expect(vids.map((v) => v.channel), c).toEqual(["Cali Crab", "Project M Nexus"]);
      expect(vids[1].kind).toBe("players");
      for (const v of vids) expect(v.items).toHaveLength(1);
    }
    expect(gameGuideLessons("pplus")).toEqual([]);
    const fox = ultimateGuides("pplus", "fox")[0];
    expect(fox.items[0]).toEqual([1164, "Fox"]);
    expect(ultimateGuides("pplus", "king-dedede")[1].items[0]).toEqual([287, "Dedede"]);
    // Every part shares the video's address, so search lists the video once (it keeps the first of equal links).
    expect(searchLibrary("advanced project plus techniques").some((h) => h.game === "pplus" && h.link.url.includes("VEVRiUb4PA8"))).toBe(true);
    expect(searchLibrary("cali crab fox").some((h) => h.character === "fox" && h.link.url.endsWith("t=1164s"))).toBe(true);
  });
});

// Round 1256: every guide video shows the year it went up, so old advice shows its age.
describe("guide video years", () => {
  it("has a believable year for (nearly) every guide video", async () => {
    const { GUIDE_VIDEO_YEARS } = await import("@/lib/guideVideoYears.data");
    const all = [...ULTIMATE_GUIDE_VIDEOS, ...MELEE_GUIDE_VIDEOS];
    const dated = all.filter((v) => GUIDE_VIDEO_YEARS[v.id]);
    expect(dated.length / all.length).toBeGreaterThan(0.95);
    for (const y of Object.values(GUIDE_VIDEO_YEARS)) expect(y >= 2005 && y <= new Date().getFullYear()).toBe(true);
  });
});
