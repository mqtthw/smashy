// Doubles teams and walk-ins are kept apart from players who signed up themselves: they count, and a team's members are told things.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

const { eventAccounts } = await import("@/lib/hostedTeams");
const { getHostedEvent } = await import("@/lib/hostedEvents");

const ID = "00000000-0000-4000-8000-000000000001";
/** A database whose tables answer with these rows (the filters are ignored, except "has an account"). */
const db = (tables: Record<string, Record<string, unknown>[] | Error>) =>
  ({
    from: (table: string) => {
      const found = tables[table] ?? [];
      let rows = Array.isArray(found) ? found : [];
      const answer = () => (Array.isArray(found) ? { data: rows, error: null } : { data: null, error: found });
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        not: (column: string) => ((rows = rows.filter((r) => r[column] !== null)), q),
        range: async (from: number, to: number) => ({ ...answer(), ...(Array.isArray(found) ? { data: rows.slice(from, to + 1) } : {}) }),
        maybeSingle: async () => ({ data: rows[0] ?? null }),
      };
      return q;
    },
  }) as never;

describe("everyone to tell about an event", () => {
  it("is the members of doubles teams who have an account", async () => {
    expect(await eventAccounts(ID, db({ hosted_team_members: [{ user_id: "a" }, { user_id: "b" }, { user_id: null }] }))).toEqual(["a", "b"]);
  });
  it("is each person once, and nobody for walk-ins only", async () => {
    expect(await eventAccounts(ID, db({ hosted_entrants: [{ user_id: "a" }], hosted_team_members: [{ user_id: "a" }] }))).toEqual(["a"]);
    expect(await eventAccounts(ID, db({}))).toEqual([]);
  });
  it("is more than 1,000 people when it has to be", async () => {
    const members = Array.from({ length: 1024 }, (_, i) => ({ user_id: `m${i}` }));
    expect(await eventAccounts(ID, db({ hosted_team_members: members }))).toHaveLength(1024);
  });
  it("isn't an empty list when it can't be read", async () => {
    await expect(eventAccounts(ID, db({ hosted_team_members: new Error("timeout") }))).rejects.toThrow("timeout");
  });
});

describe("how many are signed up", () => {
  const event = (entrants: number, guests: number) => getHostedEvent(ID, db({ hosted_events: [{ id: ID, format: "double_elim", entrants: [{ count: entrants }], guests: [{ count: guests }] }] }));
  it("counts teams and walk-ins as well as players", async () => {
    expect((await event(0, 8))?.entrantCount).toBe(8);
    expect((await event(12, 3))?.entrantCount).toBe(15);
  });
});
