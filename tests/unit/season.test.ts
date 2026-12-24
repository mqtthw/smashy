// Holiday touches: which days they run, the switch that turns them off, and the pages that stay calm.
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SEASON_KEY, SEASON_SCRIPT, applySeason, burstDue, quietPage, seasonFor, seasonOn } from "@/lib/season";

/** What the script in app/layout.tsx puts on <html>, on a given day. */
function early(search: string, saved: string | null, now: Date) {
  let mark: string | null = null;
  const FakeDate = function () { return now; } as unknown as DateConstructor;
  new Function("localStorage", "document", "location", "Date", SEASON_SCRIPT)(
    { getItem: (key: string) => (key === SEASON_KEY ? saved : null) },
    { documentElement: { setAttribute: (_: string, value: string) => (mark = value) } },
    { search },
    FakeDate,
  );
  return mark;
}

describe("the dates", () => {
  it("runs Christmas from December 1 to 29, both included", () => {
    expect([seasonOn(11, 30), seasonOn(12, 1), seasonOn(12, 25), seasonOn(12, 29), seasonOn(12, 30)]).toEqual([null, "christmas", "christmas", "christmas", "newyear"]);
  });
  it("runs New Year from December 30 to January 5, both included", () => {
    expect([seasonOn(12, 29), seasonOn(12, 30), seasonOn(12, 31), seasonOn(1, 1), seasonOn(1, 5), seasonOn(1, 6)]).toEqual(["christmas", "newyear", "newyear", "newyear", "newyear", null]);
  });
  it("says the same before the page is drawn and after", () => {
    for (const day of [new Date(2026, 10, 30), new Date(2026, 11, 1), new Date(2026, 11, 29, 23, 59), new Date(2026, 11, 30), new Date(2027, 0, 1), new Date(2027, 0, 5, 23, 59), new Date(2027, 0, 6), new Date(2027, 6, 4)])
      for (const saved of [null, "", "on", "off"])
        for (const search of ["", "?season=christmas", "?season=off", "?a=1&season=christmas", "?season=newyear"])
          expect(early(search, saved, day), `${day.toDateString()} ${saved} ${search}`).toBe(seasonFor(search, saved, day));
  });
});

describe("the switch", () => {
  const christmas = new Date(2026, 11, 25);
  it("turns them off and on again", () => {
    expect(seasonFor("", "off", christmas)).toBeNull();
    expect(seasonFor("", "on", christmas)).toBe("christmas");
  });
  it("marks and clears the page", () => {
    const marks: Record<string, string> = {};
    const root = { setAttribute: (k: string, v: string) => void (marks[k] = v), removeAttribute: (k: string) => void delete marks[k] } as unknown as HTMLElement;
    applySeason("christmas", root);
    expect(marks).toEqual({ "data-season": "christmas" });
    applySeason(null, root);
    expect(marks).toEqual({});
  });
});

describe("the new year's burst", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("plays once a year, and not before midnight", () => {
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) });
    expect(burstDue(new Date(2026, 11, 31, 23, 59), "")).toBe(false);
    expect(burstDue(new Date(2027, 0, 1), "")).toBe(true);
    expect(burstDue(new Date(2027, 0, 1, 0, 5), "")).toBe(false);
    expect(burstDue(new Date(2027, 0, 3), "?season=newyear")).toBe(true);
    expect(burstDue(new Date(2028, 0, 2), "")).toBe(true);
  });
  it("doesn't repeat itself where nothing can be saved", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); } });
    expect(burstDue(new Date(2027, 0, 1), "")).toBe(false);
  });
});

it("keeps snow and confetti off games, Reels, striking and live brackets", () => {
  for (const path of ["/arcade/react", "/reels", "/reels/abc", "/strike", "/brackets/startgg/12", "/host/12/bracket", "/host/12/screen", "/host/set/4"]) expect(quietPage(path), path).toBe(true);
  for (const path of ["/", "/arcade", "/brackets", "/events", "/host/12", "/host/about", "/profile"]) expect(quietPage(path), path).toBe(false);
});

it("has every picture the styles use", () => {
  const used = [...readFileSync("src/app/look/season.css", "utf8").matchAll(/url\("\/(season\/[^"]+)"\)/g)].map((m) => m[1]);
  expect(used.length).toBeGreaterThan(2);
  for (const file of used) expect(existsSync(`public/${file}`), file).toBe(true);
});
