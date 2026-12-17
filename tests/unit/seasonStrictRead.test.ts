// A season's link preview must tell "the database was slow" from "no such season / no events yet" (round 1257):
// `strict` reads throw on a failed read; ordinary reads still treat it as nothing, as the pages expect.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/startgg", () => ({ startggQuery: async () => ({}) }));
vi.mock("@/lib/hostedEvents", () => ({ getHostedEvent: async () => null }));
vi.mock("@/lib/i18n/recipients", () => ({ langsFor: async () => new Map(), trFor: () => () => "" }));

let reply: { data: unknown; error: unknown } = { data: null, error: null };
// A query chain where every step returns itself and awaiting it gives `reply`.
const chain = (): unknown =>
  new Proxy(() => {}, {
    get: (_t, key) => (key === "then" ? (ok: (v: unknown) => void) => ok(reply) : () => chain()),
  });
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => chain() }) }));

const { getSeason, getSeasonEvents } = await import("@/lib/seasons");
const ID = "11111111-2222-3333-4444-555555555555";
const slow = { message: "TimeoutError: the database took longer than 10 s" };

beforeEach(() => {
  reply = { data: null, error: null };
});

describe("strict season reads", () => {
  it("a failed read throws only when strict", async () => {
    reply = { data: null, error: slow };
    await expect(getSeason(ID, { strict: true })).rejects.toBe(slow);
    await expect(getSeason(ID)).resolves.toBeNull();
    await expect(getSeasonEvents(ID, { strict: true })).rejects.toBe(slow);
    await expect(getSeasonEvents(ID)).resolves.toEqual([]);
  });

  it("a season that isn't there is still null, strict or not", async () => {
    await expect(getSeason(ID, { strict: true })).resolves.toBeNull();
    await expect(getSeason("not-a-season", { strict: true })).resolves.toBeNull();
    await expect(getSeasonEvents(ID, { strict: true })).resolves.toEqual([]);
  });
});
