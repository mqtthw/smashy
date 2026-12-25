// A vote that was saved while its answer got lost: the next press must show the vote that counts, not the new one.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { translate, type MessageKey } from "@/lib/i18n/core";

const db = vi.hoisted(() => ({ insert: null as { code: string; message: string } | null, mine: null as { choice: number } | null }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: () => {}, cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/i18n/server", () => ({ getT: async () => (key: MessageKey) => translate("en", key), getLang: async () => "en" }));
vi.mock("@/lib/supabase/server", () => {
  const read: Record<string, unknown> = { maybeSingle: async () => ({ data: db.mine, error: null }) };
  for (const m of ["select", "eq"]) read[m] = () => read;
  return { getVerifiedUserId: async () => "me", createClient: async () => ({ from: () => ({ ...read, insert: async () => ({ error: db.insert }) }) }) };
});

const { votePoll } = await import("@/app/feed-actions");
const { withVote } = await import("@/components/feed/PollCard");

beforeEach(() => {
  db.insert = null;
  db.mine = null;
});

describe("votePoll", () => {
  it("a first vote just counts", async () => {
    expect(await votePoll("p", 1)).toEqual({});
  });
  it("answers the earlier vote when there is one", async () => {
    db.insert = { code: "23505", message: "duplicate key" };
    db.mine = { choice: 0 };
    expect(await votePoll("p", 1)).toEqual({ choice: 0 });
  });
  it("doesn't claim the vote counted when the earlier one can't be read", async () => {
    db.insert = { code: "23505", message: "duplicate key" };
    expect((await votePoll("p", 1)).error).toBeTruthy();
  });
});

describe("withVote", () => {
  it("adds one vote and the check mark, and leaves the poll it was given alone", () => {
    const poll = { options: ["Fox", "Marth"], closesAt: "2026-12-31T00:00:00Z", counts: [2, 3], total: 5, myChoice: null };
    expect(withVote(poll, 0)).toEqual({ ...poll, counts: [3, 3], total: 6, myChoice: 0 });
    expect(poll.counts).toEqual([2, 3]);
  });
});
