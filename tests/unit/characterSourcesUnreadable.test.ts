// Round 1675: the history pages' kept answers built on every saved bracket's characters (historyFirsts.ts characterWins,
// top8Characters, arcadeTopTwo, arcadePlayers) pass an unreadable read on as round 1661's marker, kept a few seconds,
// instead of throwing inside the kept answer (which Next.js logs as a page error); callers still get the same failure.
import { afterEach, describe, expect, it, vi } from "vitest";

const lives: unknown[] = [];
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: (v: unknown) => lives.push(v), cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({}) }));

let fail = false;
const MESSAGE = "Bracket characters unreadable: AbortError: TimeoutError: the database took longer than 8 s";
vi.mock("@/lib/majorSets", async (orig) => ({
  ...(await orig<typeof import("@/lib/majorSets")>()),
  keptBracketCharacters: async () => (fail ? { unreadable: MESSAGE } : { rows: [["evo|e1", { "1000": ["Fox"] }]] }),
}));
vi.mock("@/lib/playerLinks", async (orig) => ({ ...(await orig<typeof import("@/lib/playerLinks")>()), getNameLinks: async () => new Map() }));

// winBrackets' two reads: one main Melee bracket at a major, won by player 1000.
function query(data: unknown) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "limit"]) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok, bad);
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) =>
      query(table === "majors"
        ? [{ slug: "evo", name: "EVO", start_at: "2024-07-19T00:00:00Z" }]
        : [{ major_slug: "evo", event_id: "e1", name: "Melee Singles", entrants: 1500, top8: [{ place: 1, name: "Mang0", playerId: "1000" }, { place: 2, name: "Zain", playerId: "2000" }] }]),
  }),
}));

import { arcadePlayers, arcadeTopTwo, characterWins, top8Characters } from "@/lib/historyFirsts";

afterEach(() => {
  fail = false;
  lives.length = 0;
});

const readers = [
  ["characterWins", () => characterWins("melee")],
  ["top8Characters", () => top8Characters("melee")],
  ["arcadeTopTwo", () => arcadeTopTwo("melee")],
  ["arcadePlayers", () => arcadePlayers("melee")],
] as const;

describe("history answers built on bracket characters when that read fails", () => {
  it.each(readers)("%s: still fails as before, and its kept answer is kept only seconds", async (_name, read) => {
    fail = true;
    await expect(read()).rejects.toThrow(MESSAGE);
    // The kept part returned (kept "seconds"), rather than setting "hours" and throwing inside the kept answer.
    // (winBrackets' own kept answer sets its own object, left out here.)
    expect(lives.filter((l) => typeof l === "string")).toEqual(["seconds"]);
  });

  it.each(readers)("%s: kept for hours when it works", async (_name, read) => {
    await read();
    expect(lives.filter((l) => typeof l === "string")).toEqual(["hours"]);
  });

  it("answers as before when it works", async () => {
    expect((await characterWins("melee")).wins.map((w) => [w.name, w.characters])).toEqual([["Mang0", ["Fox"]]]);
    expect(await top8Characters("melee")).toEqual([{ majorSlug: "evo", startAt: "2024-07-19T00:00:00Z", rows: [["Fox"], []] }]);
  });
});
