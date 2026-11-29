// Reading every row a page at a time (round 1068): the database answers at most 1,000 rows a request.
import { describe, expect, it } from "vitest";
import { PAGE_ROWS, allRows } from "@/lib/supabase/allRows";

const table = (n: number) => Array.from({ length: n }, (_, i) => i);
const reader = (rows: number[], asked: [number, number][]) => (from: number, to: number) => {
  asked.push([from, to]);
  return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
};

describe("allRows", () => {
  it("reads past a thousand rows, a page at a time", async () => {
    const asked: [number, number][] = [];
    expect(await allRows(reader(table(2500), asked))).toEqual(table(2500));
    expect(asked).toEqual([[0, PAGE_ROWS - 1], [PAGE_ROWS, 2 * PAGE_ROWS - 1], [2 * PAGE_ROWS, 3 * PAGE_ROWS - 1]]);
  });

  it("asks once more after an exactly full page, and stops at max", async () => {
    const asked: [number, number][] = [];
    expect((await allRows(reader(table(1000), asked))).length).toBe(1000);
    expect(asked.length).toBe(2);
    expect((await allRows(reader(table(5000), []), 2000)).length).toBe(2000);
  });

  it("fails rather than return part of the rows", async () => {
    await expect(allRows(() => Promise.resolve({ data: null, error: new Error("database is down") }))).rejects.toThrow(/database is down/);
  });
});
