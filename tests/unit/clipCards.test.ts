import { describe, expect, it } from "vitest";
import { clipCaption, hashtagPattern, pickClipCards } from "@/lib/clipCards";
import { GLOSSARY, TERM_IDS } from "@/lib/glossary";
import { TERM_VIDEOS } from "@/lib/glossaryVideos";

describe("clip cards", () => {
  const admins = new Set(["admin"]);
  const tags = ["wavedash", "lcancel"];

  it("takes an admin's post, and anyone's post an admin reposted", () => {
    const rows = [
      { id: "a", authorId: "someone", body: "my #wavedash" },
      { id: "b", authorId: "someone", body: "a clean #wavedash" },
      { id: "c", authorId: "admin", body: "#lcancel on hit" },
    ];
    expect(pickClipCards(rows, admins, new Set(), tags)).toEqual([{ id: "c", tag: "lcancel" }]);
    expect(pickClipCards(rows, admins, new Set(["b"]), tags)).toEqual([{ id: "b", tag: "wavedash" }, { id: "c", tag: "lcancel" }]);
  });

  it("keeps the oldest clip per term, ignores other hashtags, and reads tags in any case", () => {
    const rows = [
      { id: "old", authorId: "admin", body: "#Wavedash #fox" },
      { id: "new", authorId: "admin", body: "#wavedash again, and #lcancel" },
    ];
    expect(pickClipCards(rows, admins, new Set(), tags)).toEqual([{ id: "old", tag: "wavedash" }, { id: "new", tag: "lcancel" }]);
  });

  it("matches whole hashtags only", () => {
    const re = new RegExp(hashtagPattern(tags), "i");
    expect(re.test("see #wavedash.")).toBe(true);
    expect(re.test("#Lcancel")).toBe(true);
    expect(re.test("#wavedashing")).toBe(false);
  });

  it("makes a one-line caption without hashtags or links", () => {
    expect(clipCaption("Slide out of a jump\n#wavedash #fox https://example.com/x")).toBe("Slide out of a jump");
  });
});

describe("glossary", () => {
  it("has unique ids that work as hashtags", () => {
    expect(new Set(TERM_IDS).size).toBe(TERM_IDS.length);
    for (const id of TERM_IDS) expect(id).toMatch(/^[a-z][a-z0-9]{1,40}$/);
    expect(GLOSSARY.map((g) => g.id)).toEqual(["tournament", "basics", "smash64", "melee", "meleemove", "meleedefence", "meleeledge", "meleepressure", "meleechars", "brawl", "smash4", "ultimate", "smashy"]);
  });
  it("has a well-formed video only for terms that exist", () => {
    const videos = Object.entries(TERM_VIDEOS);
    expect(videos.length).toBeGreaterThan(20);
    for (const [term, v] of videos) {
      expect(TERM_IDS, term).toContain(term);
      if (v!.id) expect(v!.id).toMatch(/^[\w-]{11}$/);
      else expect(v!.url).toMatch(/^https:\/\//);
      expect(v!.title.length).toBeGreaterThan(3);
      expect(v!.by.length).toBeGreaterThan(1);
    }
  });
  it("links every Melee term to the SmashWiki page its meaning was read from", () => {
    const melee = GLOSSARY.filter((g) => g.id.startsWith("melee")).flatMap((g) => g.terms);
    expect(melee.length).toBeGreaterThan(60);
    for (const term of melee) expect(term.wiki, term.id).toBeTruthy();
  });
  it("links every Smash 64, Brawl and Smash 4 term to its SmashWiki page", () => {
    for (const id of ["smash64", "brawl", "smash4"]) {
      const terms = GLOSSARY.find((g) => g.id === id)!.terms;
      expect(terms.length).toBeGreaterThanOrEqual(8);
      for (const term of terms) expect(term.wiki, term.id).toBeTruthy();
    }
  });
  it("links the Ultimate terms too (all but ledge trap, which has no SmashWiki page)", () => {
    const ultimate = GLOSSARY.find((g) => g.id === "ultimate")!.terms;
    expect(ultimate.length).toBeGreaterThanOrEqual(20);
    for (const term of ultimate) if (term.id !== "ledgetrap") expect(term.wiki, term.id).toBeTruthy();
  });
});
