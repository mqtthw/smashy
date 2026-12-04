import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
import { firstPageThatFits } from "@/lib/startgg";

const tooBig = () => new Error("start.gg request failed: Your query complexity is too high. A maximum of 1000 objects may be returned by each request. (actual: 1052)");

describe("firstPageThatFits (round 1172)", () => {
  it("keeps the page size when the reply fits", async () => {
    const ask = vi.fn(async (n: number) => `page of ${n}`);
    await expect(firstPageThatFits(ask, 50)).resolves.toEqual({ data: "page of 50", perPage: 50 });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("halves the page size until start.gg accepts it (a crew event's 50 sets)", async () => {
    const ask = vi.fn(async (n: number) => {
      if (n * 21 + 2 > 1000) throw tooBig();
      return n;
    });
    await expect(firstPageThatFits(ask, 50)).resolves.toEqual({ data: 25, perPage: 25 });
    expect(ask.mock.calls.map((c) => c[0])).toEqual([50, 25]);
  });

  it("gives up at the smallest size", async () => {
    const ask = vi.fn(async (n: number): Promise<number> => {
      throw Object.assign(tooBig(), { size: n });
    });
    await expect(firstPageThatFits(ask, 50, 10)).rejects.toThrow(/complexity/);
    expect(ask.mock.calls.map((c) => c[0])).toEqual([50, 25, 12, 10]);
  });

  it("passes other errors straight on, without retrying", async () => {
    const ask = vi.fn(async (n: number): Promise<number> => {
      throw new Error(`${n}: start.gg is busy right now (rate limited)`);
    });
    await expect(firstPageThatFits(ask, 50)).rejects.toThrow(/busy/);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
