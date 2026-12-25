// The sign-up steps after the tag: once an answer is saved, the browser forgets the empty form, so Back can't save it over.
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: () => void calls.push("refresh") }));
vi.mock("next/navigation", () => ({ RedirectType: {}, redirect: (to: string) => { calls.push(to); throw new Error("NEXT_REDIRECT"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "en" }) }), headers: async () => new Headers() }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/signupSourceServer", () => ({ recordSignupSource: async () => {} }));
vi.mock("@/lib/viewerRegion", () => ({ detectedRegion: async () => null }));
vi.mock("@/lib/welcomeMessage", () => ({ sendWelcomeMessage: async () => {} }));
vi.mock("@/lib/supabase/server", () => ({
  getVerifiedUserId: async () => "me",
  createClient: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { tag: "Ada" } }) }) }),
      update: () => ({ eq: async () => { calls.push("saved"); return { error: null }; } }),
    }),
  }),
}));

const { saveArea, saveGames } = await import("@/app/welcome/actions");

describe("a sign-up step that saved", () => {
  beforeEach(() => void (calls.length = 0));
  it("refreshes after the games and mains, before moving on", async () => {
    const f = new FormData();
    f.append("games", "ultimate");
    f.set("mains", "[]");
    await expect(saveGames({}, f)).rejects.toThrow("NEXT_REDIRECT");
    expect(calls.slice(0, 2)).toEqual(["saved", "refresh"]);
    expect(calls).toHaveLength(3);
  });
  it("refreshes after the city", async () => {
    const f = new FormData();
    f.set("home_city", "Austin");
    await expect(saveArea({}, f)).rejects.toThrow("NEXT_REDIRECT");
    expect(calls.slice(0, 2)).toEqual(["saved", "refresh"]);
  });
});
