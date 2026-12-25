// getVerifiedUserId tells "signed out" from "the sign-in service didn't answer": the second used to send a signed-in
// person off the page to sign in, and the like or post they pressed was lost.
import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ answer: {} as unknown }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser: async () => auth.answer } }) }));

const { getVerifiedUserId } = await import("@/lib/supabase/server");

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test");
});

describe("getVerifiedUserId", () => {
  it("answers the signed-in person", async () => {
    auth.answer = { data: { user: { id: "me" } }, error: null };
    expect(await getVerifiedUserId()).toBe("me");
  });
  it("answers null for no session, or one that's refused", async () => {
    auth.answer = { data: { user: null }, error: new AuthSessionMissingError() };
    expect(await getVerifiedUserId()).toBeNull();
    auth.answer = { data: { user: null }, error: new AuthApiError("User from sub claim in JWT does not exist", 403, "user_not_found") };
    expect(await getVerifiedUserId()).toBeNull();
  });
  it("throws when there was no answer", async () => {
    auth.answer = { data: { user: null }, error: new AuthRetryableFetchError("AbortError", 0) };
    await expect(getVerifiedUserId()).rejects.toThrow("AbortError");
    auth.answer = { data: { user: null }, error: new AuthRetryableFetchError("HTTP 503", 503) };
    await expect(getVerifiedUserId()).rejects.toThrow();
  });
});
