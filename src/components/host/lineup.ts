// The TO's seeding list while it's being edited (round 1625). Checking someone in or adding a walk-in reloads the
// page's players; the order the TO has made but not saved yet must survive that.

/** The freshly loaded players in the order on screen: known ones keep their place, new ones go last, gone ones leave. */
export function mergeLineup<T extends { userId: string }>(order: T[], fresh: T[]): T[] {
  const byId = new Map(fresh.map((e) => [e.userId, e]));
  const kept = order.flatMap((e) => byId.get(e.userId) ?? []);
  const known = new Set(order.map((e) => e.userId));
  return [...kept, ...fresh.filter((e) => !known.has(e.userId))];
}
