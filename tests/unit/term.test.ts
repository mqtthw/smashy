// <Term id="…"> (round 1304): a word that shows its glossary line on hover. A wrong id would quietly show a
// plain word with no card, so every id written in the source must be a real glossary term.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GLOSSARY, TERM_IDS, findTerm } from "@/lib/glossary";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(name) ? [p] : [];
  });
}

describe("glossary terms on pages", () => {
  it("finds a term by its id, and nothing for an unknown one", () => {
    expect(findTerm("wavedash")?.term).toBe("Wavedash");
    expect(findTerm("doubleelim")?.key).toBe("people.new.w.double");
    expect(findTerm("not-a-term")).toBeUndefined();
  });

  it("has no two terms with the same id (the id is also the term's place on /glossary)", () => {
    const all = GLOSSARY.flatMap((g) => g.terms.map((t) => t.id));
    expect(new Set(all).size).toBe(all.length);
  });

  it("knows Smashy's own words, but doesn't treat them as clip hashtags", () => {
    expect(findTerm("pickem")?.label).toBe("browse.majors.pickem");
    expect(TERM_IDS).not.toContain("ladder");
    expect(TERM_IDS).toContain("wavedash");
  });

  it("every <Term id> in the source is in the glossary", () => {
    const used = files("src").flatMap((p) => [...readFileSync(p, "utf8").matchAll(/<Term\s+id="([^"]+)"/g)].map((m) => `${m[1]} (${p})`));
    expect(used.filter((u) => !findTerm(u.split(" ")[0]))).toEqual([]);
  });

  it("the New players page's words are all glossary terms", () => {
    const src = readFileSync("src/app/new/page.tsx", "utf8");
    const list = /const WORDS = \[([^\]]+)\]/.exec(src)?.[1] ?? "";
    const ids = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(5);
    expect(ids.filter((id) => !findTerm(id))).toEqual([]);
  });
});
