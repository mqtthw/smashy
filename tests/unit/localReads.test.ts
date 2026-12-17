import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localReadFetch, localReadKey, isKeepable, keepsLocalReads } from "@/lib/supabase/localReads";

const REST = "https://example.supabase.co/rest/v1";

describe("keepsLocalReads", () => {
  it("is on only for a server on someone's computer", () => {
    expect(keepsLocalReads({ NODE_ENV: "development" })).toBe(true);
    expect(keepsLocalReads({ NODE_ENV: "production" })).toBe(true); // next start, or a build, on a computer
    expect(keepsLocalReads({ NODE_ENV: "production", VERCEL: "1" })).toBe(false); // the live site and its builds
    expect(keepsLocalReads({ NODE_ENV: "production", CI: "true" })).toBe(false);
    expect(keepsLocalReads({ NODE_ENV: "test" })).toBe(false);
    expect(keepsLocalReads({ NODE_ENV: "development", VITEST: "true" })).toBe(false); // tests get the real answer
    expect(keepsLocalReads({ NODE_ENV: "development", SMASHY_FRESH_READS: "1" })).toBe(false);
  });
});

describe("isKeepable", () => {
  it("keeps plain reads of the saved sets only", () => {
    expect(isKeepable(`${REST}/major_sets?select=set_id&game=eq.melee`, undefined)).toBe(true);
    expect(isKeepable(`${REST}/major_sets?select=set_id`, "GET")).toBe(true);
    expect(isKeepable(`${REST}/major_sets`, "POST")).toBe(false);
    expect(isKeepable(`${REST}/major_sets?select=set_id`, "HEAD")).toBe(false); // a count
    expect(isKeepable(`${REST}/major_set_progress?select=done_at`, "GET")).toBe(false); // a job's progress must be live
    expect(isKeepable(`${REST}/posts?select=id`, "GET")).toBe(false);
    expect(isKeepable(`${REST}/rpc/take_startgg_slots`, "GET")).toBe(false);
    expect(isKeepable("https://example.supabase.co/auth/v1/settings", "GET")).toBe(false);
  });
});

describe("localReadKey", () => {
  it("differs by address, key and paging, and never contains the key", () => {
    const url = `${REST}/major_sets?select=set_id`;
    const guest = localReadKey(url, new Headers({ apikey: "guest-key" }));
    expect(guest).toMatch(/^[0-9a-f]{64}$/);
    expect(guest).toBe(localReadKey(url, new Headers({ apikey: "guest-key" })));
    expect(guest).not.toBe(localReadKey(url, new Headers({ apikey: "server-key" })));
    expect(guest).not.toBe(localReadKey(`${url}&hidden=eq.false`, new Headers({ apikey: "guest-key" })));
    expect(guest).not.toBe(localReadKey(url, new Headers({ apikey: "guest-key", range: "0-999" })));
    expect(guest).not.toContain("guest-key");
  });
});

describe("localReadFetch", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "smashy-local-reads-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  const answering = (body: string, status = 200) =>
    vi.fn(async () => new Response(body, { status, headers: { "content-type": "application/json", "content-range": "0-0/*" } }));

  it("reads once, then answers from the saved copy", async () => {
    const real = answering('[{"slug":"genesis"}]');
    const url = `${REST}/major_sets?select=set_id`;
    const first = await localReadFetch(real, url, { headers: { apikey: "k" } });
    expect(await first.json()).toEqual([{ slug: "genesis" }]);
    const second = await localReadFetch(real, url, { headers: { apikey: "k" } });
    expect(await second.json()).toEqual([{ slug: "genesis" }]);
    expect(second.headers.get("content-range")).toBe("0-0/*");
    expect(real).toHaveBeenCalledTimes(1);
  });

  it("reads again for another key or another query", async () => {
    const real = answering("[]");
    await localReadFetch(real, `${REST}/major_sets?select=set_id`, { headers: { apikey: "a" } });
    await localReadFetch(real, `${REST}/major_sets?select=set_id`, { headers: { apikey: "b" } });
    await localReadFetch(real, `${REST}/major_sets?select=winner`, { headers: { apikey: "a" } });
    expect(real).toHaveBeenCalledTimes(3);
  });

  it("never keeps a failed read or a change", async () => {
    const failing = answering('{"message":"busy"}', 503);
    await localReadFetch(failing, `${REST}/major_sets?select=set_id`, {});
    await localReadFetch(failing, `${REST}/major_sets?select=set_id`, {});
    expect(failing).toHaveBeenCalledTimes(2);
    const writing = answering("[]", 201);
    await localReadFetch(writing, `${REST}/major_sets`, { method: "POST" });
    await localReadFetch(writing, `${REST}/major_sets`, { method: "POST" });
    expect(writing).toHaveBeenCalledTimes(2);
  });
});
