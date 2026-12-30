// Round 1681: a game's saved brackets (historyFirsts.ts winBrackets) pass a failed database read on as the failure
// marker, kept a few seconds, instead of throwing inside the kept answer (which Next.js logs as a page error); callers
// still get a failure. The four history answers built on it (characterWins and the rest) pass the marker on too.
import { afterEach, describe, expect, it, vi } from "vitest";

const lives: unknown[] = [];
const warnings: unknown[] = [];
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: (v: unknown) => lives.push(v), cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({}) }));
vi.mock("@/lib/majorSets", async (orig) => ({
  ...(await orig<typeof import("@/lib/majorSets")>()),
  keptBracketCharacters: async () => ({ rows: [["evo|e1", { "1000": ["Fox"] }]] }),
}));
vi.mock("@/lib/playerLinks", async (orig) => ({ ...(await orig<typeof import("@/lib/playerLinks")>()), getNameLinks: async () => new Map() }));

let failTable: string | null = null;
const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 8 s", details: "", hint: "", code: "" };
function query(table: string, data: unknown) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "limit"]) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
    Promise.resolve(table === failTable ? { data: null, error: TIMEOUT } : { data, error: null }).then(ok, bad);
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) =>
      query(table, table === "majors"
        ? [{ slug: "evo", name: "EVO", start_at: "2024-07-19T00:00:00Z" }]
        : [{ major_slug: "evo", event_id: "e1", name: "Melee Singles", entrants: 1500, top8: [{ place: 1, name: "Mang0", playerId: "1000" }] }]),
  }),
}));

import { characterWins, winBrackets } from "@/lib/historyFirsts";

const warn = vi.spyOn(console, "warn").mockImplementation((m) => void warnings.push(m));
afterEach(() => {
  failTable = null;
  lives.length = 0;
  warnings.length = 0;
  warn.mockClear();
});

describe("winBrackets when the database read fails", () => {
  it.each(["major_events", "majors"])("%s failing: one warning, kept seconds, and the caller still gets a failure", async (table) => {
    failTable = table;
    await expect(winBrackets("melee")).rejects.toThrow("Saved brackets unreadable (melee): AbortError: TimeoutError: the database took longer than 8 s");
    expect(lives).toEqual(["seconds"]);
    expect(warnings).toHaveLength(1);
  });

  it("a history answer built on it fails the same way, kept seconds", async () => {
    failTable = "major_events";
    await expect(characterWins("melee")).rejects.toThrow("Saved brackets unreadable (melee)");
    expect(lives).toEqual(["seconds", "seconds"]);
  });

  it("answers as before when it works, kept for hours", async () => {
    const brackets = await winBrackets("melee");
    expect(brackets.map((b) => [b.majorSlug, b.eventId, b.top8[0].name])).toEqual([["evo", "e1", "Mang0"]]);
    expect(lives).toEqual([{ stale: 300, revalidate: 12 * 3600, expire: 48 * 3600 }]);
    expect(warnings).toHaveLength(0);
  });
});
