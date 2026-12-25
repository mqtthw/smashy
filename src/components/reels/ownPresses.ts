/**
 * The clips the server says you liked (or saved), with the taps made here that aren't answered yet. On a slow connection the
 * list was read before the tap and arrived after it, so the heart emptied again although the like was saved.
 */
export function withOwnPresses(ids: readonly string[], pressed: ReadonlyMap<string, boolean>): Set<string> {
  const set = new Set(ids);
  for (const [id, on] of pressed) {
    if (on) set.add(id);
    else set.delete(id);
  }
  return set;
}
