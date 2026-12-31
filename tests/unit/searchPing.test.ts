import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// The kept lists, as unstable_cache holds them: by key, a failed read isn't kept.
const store = new Map<string, unknown>();
vi.mock("@/lib/acrossReleases", () => ({
  acrossReleases: async (key: string, read: () => Promise<unknown>) => {
    if (!store.has(key)) store.set(key, await read());
    return store.get(key);
  },
}));
let pages = { tournaments: ["/events/a"], weeklies: ["/events/weekly/w"], cities: ["/events/in/us-tx/houston"], regions: [], failed: false };
vi.mock("@/lib/searchPages", () => ({ eventPages: async () => pages }));
vi.mock("@/lib/supabase/guest", () => {
  const chain: Record<string, unknown> = {};
  for (const step of ["from", "select", "is", "neq", "order"]) chain[step] = () => chain;
  chain.limit = async () => ({ data: [{ id: "h1" }], error: null });
  return { createGuestClient: () => chain };
});

import { INDEXNOW_KEY, newPages, pingSearchEngines } from "@/lib/searchPing";

const DAY = 86400_000;
const NOW = Date.UTC(2026, 11, 31, 11);
const answer = vi.fn(async () => new Response("", { status: 200 }));
const sentUrls = (call: number) => JSON.parse((answer.mock.calls[call] as unknown as [string, RequestInit])[1].body as string).urlList as string[];

beforeEach(() => {
  store.clear();
  answer.mockClear();
  pages = { tournaments: ["/events/a"], weeklies: ["/events/weekly/w"], cities: ["/events/in/us-tx/houston"], regions: [], failed: false };
  vi.stubGlobal("fetch", answer);
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://smashy.gg");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("telling Bing about new pages (round 1684)", () => {
  it("has its key in a file of the same name, as IndexNow checks", () => {
    expect(readFileSync(`public/${INDEXNOW_KEY}.txt`, "utf8")).toBe(INDEXNOW_KEY);
  });

  it("sends everything once, then only what's new, also after missed days", async () => {
    expect(await pingSearchEngines(NOW)).toEqual({ sent: 4, status: 200 });
    expect(sentUrls(0)).toContain("https://smashy.gg/events/in/us-tx/houston");
    expect(await pingSearchEngines(NOW + DAY)).toBe("nothing new");
    pages = { ...pages, tournaments: ["/events/a", "/events/b"] };
    expect(await pingSearchEngines(NOW + 4 * DAY)).toEqual({ sent: 1, status: 200 });
    expect(sentUrls(1)).toEqual(["https://smashy.gg/events/b"]);
  });

  it("sends the same pages again the next day when Bing refuses them", async () => {
    answer.mockResolvedValueOnce(new Response("SiteVerificationNotCompleted", { status: 403 }));
    await expect(pingSearchEngines(NOW)).rejects.toThrow("Bing answered 403");
    expect(await pingSearchEngines(NOW + DAY)).toEqual({ sent: 4, status: 200 });
  });

  it("doesn't call pages new after a day a list couldn't be read", () => {
    const { send, keep } = newPages(["/a"], ["/a", "/b"], true);
    expect(send).toEqual([]);
    expect(newPages(["/a", "/b"], keep, false).send).toEqual([]);
  });

  it("sends new pages past the 5,000 cap the next day, rather than forgetting them", () => {
    const today = Array.from({ length: 5003 }, (_, i) => `/p${i}`);
    const first = newPages(today, ["/p0"], false);
    expect(first.send).toHaveLength(5000);
    expect(first.send[0]).toBe("/p1");
    const second = newPages(today, first.keep, false);
    expect(second.send).toEqual(["/p5001", "/p5002"]);
    expect(newPages(today, second.keep, false).send).toEqual([]);
    // After a failed read too.
    expect(newPages(today, newPages(today, ["/old"], true).keep, true).send).toEqual(["/p5000", "/p5001", "/p5002"]);
  });

  it("stays quiet anywhere but the live site", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await pingSearchEngines(NOW)).toBe("not live");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://smashy-test.vercel.app");
    expect(await pingSearchEngines(NOW)).toBe("not live");
    expect(answer).not.toHaveBeenCalled();
  });
});
