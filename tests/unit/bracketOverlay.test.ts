// The stream overlay for start.gg brackets (round 1077): follows the deepest live set, shows tags and scores safely.
import { describe, expect, it, vi } from "vitest";
import type { Bracket, BracketSet, SetPlayer } from "@/lib/brackets/types";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/hostedBracket", () => ({}));
vi.mock("@/lib/hostedEvents", () => ({}));
vi.mock("@/lib/liveSet", () => ({}));
vi.mock("@/lib/streamSet", () => ({}));
vi.mock("@/lib/commentary", () => ({}));
vi.mock("@/lib/supabase/server", () => ({}));

const p = (id: string, name: string, score: number | null, won = false, prefix: string | null = null): SetPlayer => ({ entrantId: id, name, prefix, seed: null, score, won });
const set = (id: string, round: number, state: BracketSet["state"], a: SetPlayer, b: SetPlayer): BracketSet => ({ id, identifier: null, round, roundLabel: "Winners Final", winnersSide: true, state, players: [a, b], waitingOn: [null, null], completedAt: null });
let bracket: Bracket | null | undefined;
vi.mock("@/lib/brackets", () => ({ getBracket: async () => bracket }));

const { bracketOverlayResponse } = await import("@/lib/streamOverlay");

describe("bracket stream overlay", () => {
  it("shows the deepest live set's tags, sponsors and scores, escaped", async () => {
    bracket = {
      event: { source: "startgg", eventId: "9", eventName: "Melee Singles", game: "melee", tournamentName: "Big <House>", tournamentSlug: null, sourceUrl: "", groups: [] },
      groupId: "g", type: "double", live: true, finished: false,
      rounds: [{ key: "w", label: "", winnersSide: true, round: 3, sets: [set("1", 1, "live", p("a", "X", 0), p("b", "Y", 1)), set("2", 3, "live", p("c", "Mang0", 2, false, "C9"), p("d", "<Zain>", 1))] }],
    };
    const html = await (await bracketOverlayResponse("startgg", "9", null, null)).text();
    expect(html).toContain("C9 | Mang0");
    expect(html).toContain("&lt;Zain&gt;");
    expect(html).not.toContain("<Zain>");
    expect(html).toContain("Big &lt;House&gt;");
    expect(html).toContain('<span class="s">2</span>');
    expect(html).toContain('http-equiv="refresh" content="5"');
  });

  it("says it's starting soon with no set, and 404s for a bracket that doesn't exist", async () => {
    bracket = { event: { source: "startgg", eventId: "9", eventName: "Melee Singles", game: "melee", tournamentName: "T", tournamentSlug: null, sourceUrl: "", groups: [] }, groupId: "g", type: "double", live: false, finished: false, rounds: [] };
    expect(await (await bracketOverlayResponse("startgg", "9", null, null)).text()).toContain("Starting soon");
    bracket = null;
    expect((await bracketOverlayResponse("startgg", "9", null, null)).status).toBe(404);
  });
});
