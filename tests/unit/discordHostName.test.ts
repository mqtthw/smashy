// The bot's answers are posted for a whole Discord server, so a teen who linked it isn't named in them.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const HOST = { id: "host-1", tag: "TeenTag", handle: "teenhandle" };
let visible = false; // whether a signed-out visitor can see the host's profile
const table = (rows: Record<string, unknown[]>) => ({
  from: (name: string) => {
    const q: Record<string, unknown> = { maybeSingle: async () => ({ data: rows[name]?.[0] ?? null }), limit: async () => ({ data: rows[name] ?? [] }), upsert: async () => ({ error: null }) };
    for (const step of ["select", "eq", "is", "neq", "or", "order", "delete"]) q[step] = () => q;
    return q;
  },
});
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => table({ discord_servers: [{ host_id: HOST.id }], profiles: [HOST], discord_link_codes: [{ host_id: HOST.id, expires_at: "2099-01-01T00:00:00Z" }] }),
}));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => table({ profiles: visible ? [HOST] : [], hosted_events: [] }) }));
vi.mock("@/lib/hostedEvents", () => ({ getMyActiveHostedSets: async () => [] }));
vi.mock("@/lib/brackets/startgg", () => ({ getMySets: async () => [] }));
vi.mock("@/lib/seasons", () => ({ currentSeasonOf: async () => null, getSeasonEvents: async () => [], getStandings: async () => [], seasonRanksFor: async () => [], seasonsCounting: async () => [] }));
vi.mock("@/lib/playerIndex", () => ({ searchSavedPlayers: async () => [] }));
vi.mock("@/lib/playerStats", () => ({ playerOnSmashy: async () => ({ allowed: false }) }));
vi.mock("@/lib/majorEvents", () => ({ getPlayerMajors: async () => [] }));
vi.mock("@/lib/majorSets", () => ({ getMajorHeadToHead: async () => [] }));

const { answer } = await import("@/lib/discordBot");
const ask = async (data: object, locale = "en-US") =>
  ((await answer({ type: 2, guild_id: "100000000000000042", locale, member: { user: { id: "200000000000000001" }, permissions: String(1 << 5) }, data } as never)) as { data: { content: string } }).data.content;
const connect = { name: "smashy", options: [{ name: "connect", type: 1, options: [{ name: "code", type: 3, value: "BOTTEST1" }] }] };
const commands = [connect, { name: "bracket" }, { name: "upcoming" }, { name: "season" }];

describe("the linked host's name in the bot's answers", () => {
  beforeEach(() => void (visible = false));

  it("is left out for a teen, with no link to their profile, in every language", async () => {
    for (const locale of ["en-US", "es-ES", "ja", "fr"])
      for (const data of commands) {
        const text = await ask(data, locale);
        expect(text).not.toMatch(/teentag|teenhandle/i);
        expect(text).not.toContain("hostsetup.");
      }
    expect(await ask(connect)).toContain("this TO's events");
    expect(await ask({ name: "season" })).toMatch(/^This TO doesn't run a season/);
    expect(await ask({ name: "upcoming" })).toContain("/events>");
  });

  it("is there for everyone else", async () => {
    visible = true;
    for (const data of commands) expect(await ask(data)).toContain("TeenTag");
    expect(await ask({ name: "upcoming" })).toContain("/u/teenhandle?tab=events");
  });
});
