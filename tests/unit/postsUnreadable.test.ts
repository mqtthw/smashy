// A post list whose second read failed (a slow database) is an error to try again, not an empty list.
import { beforeEach, describe, expect, it, vi } from "vitest";

const TIMEOUT = { message: "AbortError: the database took longer than 8 s", code: "" };
type Read = { table: string; calls: string[] };
/** Answers each read; the test says which one fails. */
const db = vi.hoisted(() => ({ fails: (() => false) as (r: { table: string; calls: string[] }) => boolean, rows: {} as Record<string, unknown[]> }));
const fakeDb = () => {
  const from = (table: string) => {
    const read: Read = { table, calls: [] };
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "limit", "order", "is", "not", "gt", "lt", "lte", "gte", "or", "maybeSingle"]) {
      chain[m] = (...args: unknown[]) => {
        read.calls.push(`${m}:${args[0] ?? ""}`);
        return chain;
      };
    }
    chain.then = (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => {
      const rows = db.rows[table] ?? [];
      const one = read.calls.includes("maybeSingle:");
      return Promise.resolve(db.fails(read) ? { data: null, error: TIMEOUT } : { data: one ? (rows[0] ?? null) : rows, error: null }).then(ok, no);
    };
    return chain;
  };
  return { from, rpc: () => from("rpc") };
};
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fakeDb() }));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => fakeDb() }));

const { getFeed, getFollowingFeed, getMatchupPosts, getPostWithReplies, getSavedPosts, getThreads } = await import("@/lib/posts");
const ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  db.fails = () => false;
  db.rows = {};
});

describe("posts that couldn't be read", () => {
  it("a thread whose replies didn't load", async () => {
    db.rows.posts = [{ id: ID }];
    db.fails = (r) => r.calls.includes("eq:parent_id");
    await expect(getPostWithReplies(ID, null)).rejects.toBe(TIMEOUT);
  });
  it("a missing post is still just missing", async () => {
    db.fails = (r) => r.calls.includes("eq:parent_id");
    expect(await getPostWithReplies(ID, null)).toBeNull();
  });
  it("a feed whose posts or reposters didn't load", async () => {
    db.rows.following_feed_items = db.rows.feed_items = [{ kind: "repost", post_id: ID, actor_id: "a", at: "2026-12-24T00:00:00Z" }];
    db.fails = (r) => r.table === "posts";
    await expect(getFollowingFeed({ userId: "me" })).rejects.toBe(TIMEOUT);
    await expect(getFeed({ userId: null })).rejects.toBe(TIMEOUT);
    db.fails = (r) => r.table === "profiles";
    await expect(getFollowingFeed({ userId: "me" })).rejects.toBe(TIMEOUT);
  });
  it("saved posts, a matchup's posts and a board's older threads", async () => {
    db.fails = (r) => r.table === "bookmarks";
    await expect(getSavedPosts("me")).rejects.toBe(TIMEOUT);
    db.fails = (r) => r.table === "posts";
    await expect(getMatchupPosts("melee", "fox", "marth", null)).rejects.toBe(TIMEOUT);
    db.fails = (r) => r.calls.includes("order:created_at");
    await expect(getThreads({ sort: "hot", userId: null })).rejects.toBe(TIMEOUT);
  });
  it("a guest's poll whose votes didn't load isn't kept as a poll with no votes", async () => {
    db.rows.feed_items = [{ kind: "post", post_id: ID, actor_id: "a", at: "2026-12-24T00:00:00Z" }];
    db.rows.polls = [{ post_id: ID, options: ["a", "b"], closes_at: "2026-12-25T00:00:00Z" }];
    db.fails = (r) => r.table === "rpc";
    await expect(getFeed({ userId: null })).rejects.toBe(TIMEOUT);
  });
});
