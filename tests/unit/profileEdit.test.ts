// Saving "Edit profile": the browser forgets the old answers, and problems are told in the visitor's language.
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
let lang = "en";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: () => void calls.push("refresh") }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { calls.push(to); throw new Error("NEXT_REDIRECT"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: lang }) }), headers: async () => new Headers() }));
vi.mock("@/lib/avatars", () => ({ setAvatar: async () => "people.err.pictureBig", removeAvatar: async () => {} }));
vi.mock("@/lib/limits", () => ({ overLimit: async () => null }));
vi.mock("@/lib/scenes", () => ({ isSiteAdmin: async () => false }));
vi.mock("@/lib/supabase/server", () => ({
  getVerifiedUserId: async () => "me",
  createClient: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
      update: () => ({ eq: async () => { calls.push("saved"); return { error: null }; } }),
    }),
  }),
}));

const { updateProfile, uploadAvatar } = await import("@/app/profile/edit/actions");
const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ tag: "Ada", handle: "ada", ...values })) f.set(k, v);
  return f;
};

describe("saving your profile", () => {
  beforeEach(() => {
    calls.length = 0;
    lang = "en";
  });
  it("refreshes what the browser remembers before moving on", async () => {
    await expect(updateProfile({}, form({ bio: "Fox main" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(calls).toEqual(["saved", "refresh", "/u/ada?saved=1"]);
  });
  it("tells problems in the visitor's language", async () => {
    expect((await updateProfile({}, form({ bio: "my site is fox.com" }))).error).toBe("No links or contact info in your bio.");
    lang = "es";
    expect((await updateProfile({}, form({ bio: "my site is fox.com" }))).error).toMatch(/enlaces/);
    expect((await updateProfile({}, form({ handle: "admin" }))).error).toMatch(/reservado/);
    expect((await updateProfile({}, form({ tag: "Smashy" }))).error).toMatch(/equipo de Smashy/);
    const picture = new FormData();
    picture.set("file", new File(["x"], "a.png", { type: "image/png" }));
    expect((await uploadAvatar(picture)).error).toMatch(/8 MB/);
    expect(calls).toEqual([]);
  });
});
