import { afterEach, describe, expect, it, vi } from "vitest";

const lives: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: (p: string) => lives.push(p) }));

import { getAuthProviders } from "@/lib/authProviders";

const answer = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe("getAuthProviders", () => {
  afterEach(() => {
    lives.length = 0;
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const withSupabase = () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "dummy");
  };

  it("reads Google as on and keeps the answer an hour", async () => {
    withSupabase();
    vi.stubGlobal("fetch", vi.fn(async () => answer(200, { external: { google: true } })));
    expect(await getAuthProviders()).toEqual({ google: true });
    expect(lives).toEqual(["hours"]);
  });

  it("keeps a plain 'off' an hour too", async () => {
    withSupabase();
    vi.stubGlobal("fetch", vi.fn(async () => answer(200, { external: { google: false } })));
    expect(await getAuthProviders()).toEqual({ google: false });
    expect(lives).toEqual(["hours"]);
  });

  it("counts a slow Supabase as off, but only for seconds", async () => {
    withSupabase();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("timed out", "TimeoutError"); }));
    expect(await getAuthProviders()).toEqual({ google: false });
    expect(lives).toEqual(["seconds"]);
  });

  it("counts an error answer as off, but only for seconds", async () => {
    withSupabase();
    vi.stubGlobal("fetch", vi.fn(async () => answer(503, {})));
    expect(await getAuthProviders()).toEqual({ google: false });
    expect(lives).toEqual(["seconds"]);
  });

  it("without Supabase settings, is off for the hour (nothing to retry)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await getAuthProviders()).toEqual({ google: false });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(lives).toEqual(["hours"]);
  });
});
