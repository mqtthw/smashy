// Post videos on Cloudflare R2 (round 1458): signed links, the /v forward, and where saved paths point.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { postVideoUrl } from "@/lib/postVideoLinks";

vi.mock("server-only", () => ({}));
const U = "0f8b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const V = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

beforeEach(() => {
  vi.resetModules();
  Object.assign(process.env, { R2_ACCOUNT_ID: "acct", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "videos" });
});
afterEach(() => {
  for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]) delete process.env[k];
});

describe("postVideoUrl", () => {
  it("points R2 videos at Smashy's own forward, older ones too, and still pictures at Supabase", () => {
    expect(postVideoUrl(`r2:${U}/${V}.mp4`)).toBe(`/v/${U}/${V}.mp4`);
    expect(postVideoUrl(`${U}/${V}.mp4`)).toBe(`/v/${U}/${V}.mp4`); // round 1669
    expect(postVideoUrl(`${U}/${V}.webp`)).toMatch(/\/storage\/v1\/object\/public\/post-videos\/.+\.webp$/);
  });
});

describe("r2", () => {
  it("is off until all four settings are there", async () => {
    delete process.env.R2_BUCKET;
    expect((await import("@/lib/r2")).r2On()).toBe(false);
  });

  it("signs a link that expires, for Smashy's own file shapes only", async () => {
    const { r2Link, r2On } = await import("@/lib/r2");
    expect(r2On()).toBe(true);
    const link = new URL(await r2Link(`${U}/${V}.mp4`, "GET", 3600));
    expect(link.origin).toBe("https://acct.r2.cloudflarestorage.com");
    expect(link.pathname).toBe(`/videos/${U}/${V}.mp4`);
    expect(link.searchParams.get("X-Amz-Expires")).toBe("3600");
    expect(link.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(link.toString()).not.toContain("secret");
    await expect(r2Link("../other/file.mp4", "GET", 60)).rejects.toThrow();
    await expect(r2Link(`${U}/${V}.mp4?x`, "GET", 60)).rejects.toThrow();
  });
});

describe("GET /v/...", () => {
  const call = async (key: string[]) => {
    const { GET } = await import("@/app/v/[...key]/route");
    return GET(new Request("https://smashy.gg/v/x"), { params: Promise.resolve({ key }) } as never);
  };

  /** Stands in for R2, Supabase's storage and the list of videos; answers what was asked for. */
  const world = (o: { onR2?: boolean; listed?: boolean; onSupabase?: boolean; putFails?: boolean }) => {
    const asked: string[] = [];
    let onR2 = !!o.onR2;
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ limit: async () => ({ data: o.listed === false ? [] : [{ id: 1 }], error: null }) }) }) }) }) }),
    }));
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const r = input instanceof Request ? input : null;
      const method = r?.method ?? init?.method ?? "GET";
      const host = new URL(r?.url ?? String(input)).host;
      asked.push(`${method} ${host.includes("r2.cloudflarestorage") ? "r2" : "supabase"}`);
      if (!host.includes("r2.cloudflarestorage")) return o.onSupabase === false ? new Response(null, { status: 400 }) : new Response("video");
      if (method === "PUT") {
        if (o.putFails) return new Response(null, { status: 403 });
        onR2 = true;
        return new Response(null);
      }
      return new Response(null, { status: onR2 ? 200 : 404 });
    });
    process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
    return asked;
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock("@/lib/supabase/admin");
  });

  it("copies an older video to R2 the first time only", async () => {
    const asked = world({});
    const [a, b] = await Promise.all([call([U, `${V}.mp4`]), call([U, `${V}.mp4`])]); // two people at once share one copy
    for (const res of [a, b, await call([U, `${V}.mp4`])]) expect(res.headers.get("location")).toContain("r2.cloudflarestorage.com");
    expect(asked.filter((x) => x === "GET supabase")).toHaveLength(1);
    expect(asked.filter((x) => x === "PUT r2")).toHaveLength(1);
  });

  it("a video that's gone is a 404, even while Supabase's network still has it", async () => {
    let asked = world({ listed: false });
    expect((await call([U, `${V}.mp4`])).status).toBe(404);
    expect(asked).not.toContain("PUT r2");
    vi.resetModules();
    asked = world({ onSupabase: false });
    expect((await call([U, `${V}.mp4`])).status).toBe(404);
  });

  it("falls back to Supabase when the copy fails, and doesn't download it again for the next person", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const asked = world({ putFails: true });
    for (let i = 0; i < 3; i++) expect((await call([U, `${V}.mp4`])).headers.get("location")).toContain("/storage/v1/object/public/post-videos/");
    expect(asked.filter((x) => x === "GET supabase")).toHaveLength(1);
    warn.mockRestore();
  });

  it("forwards a video to a signed R2 link, kept half an hour", async () => {
    world({ onR2: true });
    const res = await call([U, `${V}.mp4`]);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain(`/videos/${U}/${V}.mp4?`);
    expect(res.headers.get("cache-control")).toContain("s-maxage=1800");
  });

  it("refuses anything else, and uses Supabase while R2 is off", async () => {
    world({});
    expect((await call([U, `${V}.mov`])).status).toBe(404); // raw uploads are never shown
    expect((await call(["..", `${V}.mp4`])).status).toBe(404);
    delete process.env.R2_ACCOUNT_ID;
    expect((await call([U, `${V}.mp4`])).headers.get("location")).toContain("/storage/v1/object/public/post-videos/");
  });
});
