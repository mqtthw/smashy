// Every row of a read, a page at a time (round 1068): the database answers at most 1,000 rows a request, whatever
// .limit() asks for, so a read that can pass a thousand has to page. `page(from, to)` runs the read for rows from..to
// (give it a stable .order() so pages don't overlap); stops at the first short page or at `max` rows.
export const PAGE_ROWS = 1000;

export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, max = 50_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += PAGE_ROWS) {
    const { data, error } = await page(from, from + PAGE_ROWS - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data ?? []).length < PAGE_ROWS) break;
  }
  return out;
}
