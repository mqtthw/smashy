// The player ids behind a bracket's entrants, for the commentator and path pages (lib/brackets/startgg.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { getStartggPlayerIds } from "@/lib/brackets/startgg";

beforeEach(() => {
  vi.stubEnv("STARTGG_API_TOKEN", "test-token");
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("getStartggPlayerIds", () => {
  it("asks for everyone in one request, and leaves out teams and unknown entrants", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      asked.push(JSON.parse(String(init.body)).query);
      return Response.json({ data: {
        e10: { participants: [{ player: { id: 1000 } }] },
        e20: { participants: [{ player: { id: 2000 } }, { player: { id: 2001 } }] },
        e30: null,
      } });
    });
    const ids = await getStartggPlayerIds(["20", "10", "10", "30", "preview_1", "4) { id } }"]);
    expect([...ids]).toEqual([["10", "1000"]]);
    expect(asked).toHaveLength(1);
    expect(asked[0].match(/entrant\(id: \d+\)/g)).toEqual(["entrant(id: 10)", "entrant(id: 20)", "entrant(id: 30)"]);
  });

  it("asks nothing with no real entrants, and gives none when start.gg fails", async () => {
    const fetched = vi.fn(async () => { throw new TypeError("fetch failed"); });
    vi.stubGlobal("fetch", fetched);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await getStartggPlayerIds(["preview_1"])).size).toBe(0);
    expect(fetched).not.toHaveBeenCalled();
    expect((await getStartggPlayerIds(["10"])).size).toBe(0);
  });
});
