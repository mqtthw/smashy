// start.gg failures in the error log must say what failed and in which request (round 1531): over HTTP/2 the
// status has no text, and the log showed just "start.gg request failed:".
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("start.gg error messages", () => {
  it("names the query, or says it has no name", async () => {
    const { queryName } = await import("@/lib/startgg");
    expect(queryName("\n  query PlayerSets($id: ID!) { player(id: $id) { id } }")).toBe("PlayerSets");
    expect(queryName("{ event }")).toBe("unnamed query");
  });

  it("gives the HTTP status when start.gg sends no message and no status text", async () => {
    vi.stubEnv("STARTGG_API_TOKEN", "test-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 502, statusText: "", json: async () => ({}) }));
    const { startggQuery } = await import("@/lib/startgg");
    await expect(startggQuery("query Winners { event }", {})).rejects.toThrow("start.gg request failed: HTTP 502 (Winners)");
  });

  it("keeps start.gg's own message and names the query for an empty reply", async () => {
    vi.stubEnv("STARTGG_API_TOKEN", "test-token");
    const { startggQuery } = await import("@/lib/startgg");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, statusText: "", json: async () => ({ errors: [{ message: "Query complexity is too high" }] }) }));
    await expect(startggQuery("query T { event }", {})).rejects.toThrow("start.gg request failed: Query complexity is too high (T)");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, statusText: "", json: async () => ({}) }));
    await expect(startggQuery("query T { event }", {})).rejects.toThrow("start.gg request failed: no data in the reply (T)");
  });
});
