// Someone turned away for being under 13 can't start again from the join window, which opens on every page.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AGE_BLOCK_COOKIE } from "@/lib/age";

let jar: Map<string, string>;
const signInWithOAuth = vi.fn(async () => ({ data: { url: "https://discord.com/x" }, error: null }));
const signOut = vi.fn(async () => ({}));
const from = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), has: (k: string) => jar.has(k), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }),
  headers: async () => new Headers({ origin: "https://smashy.gg" }),
}));
vi.mock("next/navigation", () => ({ RedirectType: {}, redirect: (to: string) => { throw new Error(`to ${to}`); } }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from, auth: { signInWithOAuth, signOut, getUser: async () => ({ error: null }) } }),
  getVerifiedUserId: async () => "me",
}));
vi.mock("@/lib/events", () => ({}));
vi.mock("@/lib/welcomeMessage", () => ({}));
vi.mock("@/lib/signupSourceServer", () => ({}));
vi.mock("@/lib/viewerRegion", () => ({}));

const { signInWithDiscord } = await import("@/app/signin/actions");
const { GET: start } = await import("@/app/auth/start/route");
const { createProfile } = await import("@/app/welcome/actions");
const open = () => start({ url: "https://smashy.gg/auth/start?provider=discord", headers: new Headers() } as never);

describe("turned away for being under 13", () => {
  beforeEach(() => {
    jar = new Map([[AGE_BLOCK_COOKIE, "1"]]);
    vi.clearAllMocks();
  });
  it("the sign-in buttons go to the page that says so", async () => {
    await expect(signInWithDiscord(new FormData())).rejects.toThrow("to /signin");
    expect((await open()).headers.get("location")).toBe("https://smashy.gg/signin");
    expect(signInWithOAuth).not.toHaveBeenCalled();
  });
  it("no new profile from an email sent before", async () => {
    const form = new FormData();
    form.set("tag", "Fox");
    await expect(createProfile({}, form)).rejects.toThrow("to /signin");
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(from).not.toHaveBeenCalled();
  });
  it("everyone else signs in as before", async () => {
    jar.clear();
    await expect(signInWithDiscord(new FormData())).rejects.toThrow("to https://discord.com/x");
    expect((await open()).headers.get("location")).toBe("https://discord.com/x");
  });
});
