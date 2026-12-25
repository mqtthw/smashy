// Following, and answering follow requests: what the buttons are told, and when the page is read again.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { translate, type MessageKey } from "@/lib/i18n/core";

const state = vi.hoisted(() => ({ error: null as { code: string; message: string } | null, refreshed: 0 }));
vi.mock("next/cache", () => ({ refresh: () => void state.refreshed++ }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("NEXT_REDIRECT"); } }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/i18n/server", () => ({ getT: async () => (key: MessageKey) => translate("en", key) }));
vi.mock("@/lib/supabase/server", () => {
  const query: Record<string, unknown> = {};
  for (const m of ["insert", "update", "delete", "eq"]) query[m] = () => query;
  query.then = (ok: (v: unknown) => unknown) => Promise.resolve({ error: state.error }).then(ok);
  return { getVerifiedUserId: async () => "me", createClient: async () => ({ from: () => query }) };
});

const { acceptFollowRequest, follow, removeFollower } = await import("@/app/follow-actions");

beforeEach(() => {
  state.error = null;
  state.refreshed = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("follow", () => {
  it("reads the page again when they were already followed, so the button says so", async () => {
    state.error = { code: "23505", message: "duplicate key" };
    expect(await follow("them")).toEqual({});
    expect(state.refreshed).toBe(1);
  });
  it("says so when it wasn't saved", async () => {
    state.error = { code: "57014", message: "canceling statement" };
    expect((await follow("them")).error).toBeTruthy();
    expect(state.refreshed).toBe(0);
  });
});

describe("follow requests", () => {
  it.each([["accept", acceptFollowRequest], ["decline", removeFollower]])("%s: an error reaches the button", async (_name, answer) => {
    expect(await answer("them")).toEqual({});
    expect(state.refreshed).toBe(1);
    state.error = { code: "57014", message: "canceling statement" };
    expect((await answer("them")).error).toBeTruthy();
    expect(state.refreshed).toBe(1);
  });
});
