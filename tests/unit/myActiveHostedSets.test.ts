// "My sets" in brackets running on Smashy (lib/hostedEvents.ts getMyActiveHostedSets). Round 1659: a read the database
// didn't answer came back as an empty list, so a player in a bracket was told there was no set waiting.
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

import { getMyActiveHostedSets } from "@/lib/hostedEvents";

const ME = "11111111-1111-4111-8111-111111111111";
const TEAM = "22222222-2222-4222-8222-222222222222";
const FOE = "33333333-3333-4333-8333-333333333333";
const WALK_IN = "44444444-4444-4444-8444-444444444444";

type Answer = { data: unknown; error: { message: string } | null };

/** A stand-in database: each table answers with what the test gives it, whatever filters are put on the read. */
function database(tables: Record<string, Answer>): { db: SupabaseClient; asked: string[] } {
  const asked: string[] = [];
  const read = (table: string) => {
    const chain: Record<string, unknown> = { then: (done: (a: Answer) => unknown) => Promise.resolve(tables[table] ?? { data: [], error: null }).then(done) };
    for (const step of ["select", "eq", "or", "in", "is", "not", "limit"]) chain[step] = () => chain;
    return chain;
  };
  return { db: { from: (table: string) => (asked.push(table), read(table)) } as unknown as SupabaseClient, asked };
}

const event = { id: "e1", name: "Friday Fights", status: "in_progress", removed_at: null };
const sets = [
  { id: "s-wait", identifier: "C", state: "waiting", p1_id: ME, p2_id: null, event },
  { id: "s-team", identifier: "B", state: "ready", p1_id: WALK_IN, p2_id: TEAM, event },
  { id: "s-live", identifier: "A", state: "live", p1_id: ME, p2_id: FOE, event },
];

describe("getMyActiveHostedSets", () => {
  it("lists my sets and my team's, the one being played first, with who's on the other side", async () => {
    const { db } = database({
      hosted_team_members: { data: [{ guest_id: TEAM }], error: null },
      hosted_sets: { data: sets, error: null },
      profiles: { data: [{ id: FOE, tag: "Zephyr" }], error: null },
      hosted_guests: { data: [{ id: WALK_IN, tag: "Door Duo" }], error: null },
    });
    expect(await getMyActiveHostedSets(ME, db)).toEqual([
      { id: "s-live", identifier: "A", state: "live", opponent: "Zephyr", eventId: "e1", eventName: "Friday Fights" },
      { id: "s-team", identifier: "B", state: "ready", opponent: "Door Duo", eventId: "e1", eventName: "Friday Fights" },
      { id: "s-wait", identifier: "C", state: "waiting", opponent: null, eventId: "e1", eventName: "Friday Fights" },
    ]);
  });

  it("says so when the sets can't be read, instead of answering that there are none", async () => {
    const { db } = database({ hosted_sets: { data: null, error: { message: "upstream request timeout" } } });
    await expect(getMyActiveHostedSets(ME, db)).rejects.toThrow(/sets not read \(upstream request timeout\)/);
  });

  it("says so when my teams can't be read: a doubles set would be missing from the list", async () => {
    const { db, asked } = database({ hosted_team_members: { data: null, error: { message: "canceling statement due to statement timeout" } } });
    await expect(getMyActiveHostedSets(ME, db)).rejects.toThrow(/teams not read/);
    expect(asked).toEqual(["hosted_team_members"]); // and doesn't go on to answer from half the picture
  });

  it("still shows the sets when only the names can't be read", async () => {
    const { db } = database({
      hosted_sets: { data: [sets[2]], error: null },
      profiles: { data: null, error: { message: "timeout" } },
      hosted_guests: { data: null, error: { message: "timeout" } },
    });
    expect(await getMyActiveHostedSets(ME, db)).toEqual([{ id: "s-live", identifier: "A", state: "live", opponent: "Player", eventId: "e1", eventName: "Friday Fights" }]);
  });

  it("asks nothing for a guest or a made-up id", async () => {
    const { db, asked } = database({});
    expect(await getMyActiveHostedSets(null, db)).toEqual([]);
    expect(await getMyActiveHostedSets("1 or 1=1", db)).toEqual([]);
    expect(asked).toEqual([]);
  });
});
