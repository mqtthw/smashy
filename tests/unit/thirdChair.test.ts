// Third Chair's Melee guide videos (rounds 1201–1203): every Melee character has its tech guide, the chapters read
// from the descriptions are clean, and search finds a tech by name, linking to its moment in the video.
import { describe, expect, it } from "vitest";
import { CHARACTERS } from "@/lib/characters";
import { thirdChairGeneral, thirdChairVideo, clockTime } from "@/lib/essentials";
import { searchLibrary } from "@/lib/librarySearch";
import { THIRD_CHAIR_VIDEOS } from "@/lib/thirdChairTechs.data";

describe("Third Chair's Melee guides", () => {
  it("has a tech guide for every Melee character, and none for other games", () => {
    for (const c of CHARACTERS.melee) expect(thirdChairVideo("melee", c.key, "tech"), c.key).not.toBeNull();
    expect(thirdChairVideo("ultimate", "marth", "tech")).toBeNull();
    expect(thirdChairGeneral("melee").map((v) => v.title)).toContain("2020 Melee Glitches Guide");
    expect(thirdChairGeneral("ultimate")).toEqual([]);
  });

  it("keeps only chapter names and times: in order, no links, no intro or outro", () => {
    for (const v of THIRD_CHAIR_VIDEOS) {
      expect(v.items.length, v.title).toBeGreaterThan(0);
      v.items.forEach(([at, name], i) => {
        expect(name, v.title).not.toMatch(/https?:|youtu|^(intro|outro|start)$/i);
        if (i) expect(at, `${v.title}: ${name}`).toBeGreaterThanOrEqual(v.items[i - 1][0]);
      });
    }
    // Marth's guide, as its description lists it.
    expect(thirdChairVideo("melee", "marth", "tech")!.items).toContainEqual([337, "Fair Waveland"]);
  });

  it("finds a tech by name in search, at its moment in the video", () => {
    const hit = searchLibrary("fair waveland").find((h) => h.character === "marth");
    expect(hit?.link.url).toBe("https://www.youtube.com/watch?v=vtwLwYbP_mg&t=337s");
    expect(hit?.link.by).toBe("Third Chair");
    expect(searchLibrary("wobble setups")[0]?.character).toBe("ice-climbers");
    // The exact name first, and run-together names ("ShineGrab", Falco's) found too.
    const shine = searchLibrary("shine grab");
    expect(shine[0]?.link.title).toBe("Shine Grab (at 3:20)");
    expect(shine.some((h) => h.character === "falco" && h.link.title.startsWith("ShineGrab"))).toBe(true);
  });

  it("writes times the way the video player does", () => {
    expect(clockTime(65)).toBe("1:05");
    expect(clockTime(3725)).toBe("1:02:05");
  });
});
