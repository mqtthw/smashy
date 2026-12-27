// Round 515: start.gg pacing gives up after a short wait instead of queueing requests for minutes.
import { describe, expect, it, vi } from "vitest";
import { MAX_SLOT_WAIT_MS, slotWait, startggQuietBy, startggWait } from "@/lib/startgg";

describe("start.gg pacing", () => {
  it("sends straight away while under the per-minute allowance", () => {
    expect(slotWait([], 100_000, 3)).toBeNull();
    expect(slotWait([90_000, 95_000], 100_000, 3)).toBeNull();
  });

  it("ignores requests older than a minute", () => {
    expect(slotWait([10_000, 20_000, 30_000], 100_000, 3)).toBeNull();
  });

  it("waits until the oldest request in the last minute is a minute old", () => {
    // Three sent at 50s, 60s, 70s; at 100s the next slot opens when the 50s one turns a minute old (110s).
    expect(slotWait([50_000, 60_000, 70_000], 100_000, 3)).toBe(10_025);
  });

  it("gives up after seconds, not minutes", () => {
    expect(MAX_SLOT_WAIT_MS).toBeLessThanOrEqual(15_000);
  });
});

describe("start.gg's object cap", () => {
  it("recognises start.gg's 'too complex' error and nothing else", async () => {
    const { isTooComplex } = await import("@/lib/startgg");
    expect(isTooComplex(new Error("start.gg request failed: Your query complexity is too high. A maximum of 1000 objects may be returned by each request. (actual: 1038)"))).toBe(true);
    expect(isTooComplex(new Error("start.gg is busy right now (rate limited): Rate limit exceeded - api-token"))).toBe(false);
    expect(isTooComplex("complexity is too high")).toBe(false);
  });
});

describe("the whole site's start.gg count", () => {
  it("goes when the site has room, and when the shared count can't be reached", async () => {
    const { waitForSlot } = await import("@/lib/startgg");
    await expect(waitForSlot(async () => 0)).resolves.toBeUndefined();
    await expect(waitForSlot(async () => null)).resolves.toBeUndefined();
  });

  it("waits for a free slot, then goes", async () => {
    const { waitForSlot } = await import("@/lib/startgg");
    const answers = [30, 0];
    let asked = 0;
    await waitForSlot(async () => (asked++, answers.shift()!));
    expect(asked).toBe(2);
  });

  it("says busy instead of waiting past the deadline", async () => {
    const { waitForSlot } = await import("@/lib/startgg");
    await expect(waitForSlot(async () => 50_000, Date.now() + 1_000)).rejects.toThrow(/busy/);
  });
});

describe("start.gg slots: shared calls, and a few counted afterwards (rounds 562, 1657)", () => {
  // A stand-in for the database's count: grants everything, and remembers what was asked for.
  const counter = () => {
    const asks: number[] = [];
    return { asks, ask: async (want: number) => (asks.push(want), { granted: want, waitMs: 0 }) };
  };

  it("a quiet server's first three requests in a minute don't ask the database", async () => {
    const { siteSlots } = await import("@/lib/startgg");
    const { asks, ask } = counter();
    const take = siteSlots(ask, () => 0);
    for (let i = 0; i < 3; i++) expect(await take()).toBe(0);
    expect(asks).toEqual([]);
  });

  it("the fourth asks for itself and the three already sent, so every request is counted", async () => {
    const { siteSlots } = await import("@/lib/startgg");
    const { asks, ask } = counter();
    const take = siteSlots(ask, () => 0);
    for (let i = 0; i < 12; i++) expect(await take()).toBe(0);
    expect(asks).toEqual([4, 4, 4]);
  });

  it("asks once for requests made together", async () => {
    const { siteSlots } = await import("@/lib/startgg");
    const { asks, ask } = counter();
    const take = siteSlots(ask, () => 0);
    expect(await Promise.all(Array.from({ length: 7 }, () => take()))).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(asks).toEqual([7]); // three sent without asking, then four together
  });

  it("forgets a request that's a minute old: start.gg doesn't count it either", async () => {
    const { siteSlots } = await import("@/lib/startgg");
    const { asks, ask } = counter();
    let t = 0;
    const take = siteSlots(ask, () => t);
    for (let i = 0; i < 10; i++) {
      await take();
      t += 21_000; // about three a minute
    }
    expect(asks).toEqual([]);
  });

  it("asks again for the rest when fewer slots are free", async () => {
    const { siteSlots } = await import("@/lib/startgg");
    const answers = [{ granted: 4, waitMs: 0 }, { granted: 0, waitMs: 3_000 }];
    const asks: number[] = [];
    const take = siteSlots(async (want) => (asks.push(want), answers.shift()!), () => 0);
    for (let i = 0; i < 3; i++) await take();
    // Seven together: one of them gets the fourth slot, three go unasked again, and the rest wait.
    const got = await Promise.all(Array.from({ length: 7 }, () => take()));
    expect(got.filter((w) => w === 0)).toHaveLength(4);
    for (const w of got.filter((w) => w !== 0)) {
      expect(w).toBeGreaterThanOrEqual(3_000);
      expect(w).toBeLessThan(3_250);
    }
    expect(asks).toEqual([10, 6]);
  });

  it("counts what it sent before letting anyone else go when only some of it fits", async () => {
    const { siteSlots } = await import("@/lib/startgg");
    const answers = [{ granted: 2, waitMs: 0 }, { granted: 2, waitMs: 0 }];
    const asks: number[] = [];
    const take = siteSlots(async (want) => (asks.push(want), answers.shift()!), () => 0);
    for (let i = 0; i < 3; i++) await take();
    expect(await take()).toBeGreaterThanOrEqual(250); // two of the three are counted now; this one tries again shortly
    expect(asks).toEqual([4]);
  });

  it("answers null without a shared count", async () => {
    const { siteSlots } = await import("@/lib/startgg");
    const take = siteSlots(async () => null, () => 0);
    for (let i = 0; i < 3; i++) await take();
    expect(await take()).toBeNull();
  });
});

// Round 1662: work that comes after a busy job waits for this server's minute to clear.
describe("waiting for start.gg to be quiet", () => {
  it("says no wait when nothing was sent", () => expect(startggWait()).toBe(0));
  it("waits until the count has dropped", async () => {
    const counts = [60, 30, 5];
    const pause = vi.fn(async () => {});
    expect(await startggQuietBy(Date.now() + 60_000, 5, () => counts.shift() ?? 0, pause)).toBe(true);
    expect(pause).toHaveBeenCalledTimes(2);
  });
  it("gives up at the time limit", async () => {
    const pause = vi.fn(async () => {});
    expect(await startggQuietBy(Date.now() + 500, 5, () => 60, pause)).toBe(false);
    expect(pause).not.toHaveBeenCalled();
  });
});
