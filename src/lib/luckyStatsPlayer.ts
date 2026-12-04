// A player as Lucky Stats describes them (round 1113, lib/luckyStats.ts): its Melee rating, rank, Lucky Rank points,
// region rank and advanced stats, read from GET /api/v1/players/resolve. Lucky Stats' answer is another site's data,
// so every field is checked and anything unexpected is left out. Pure: shared by the server, the card and the tests.

export const LUCKY_SITE = "https://luckystats.gg";

export type LuckyPlayer = {
  /** Lucky Stats' own number for them (round 1118: head-to-heads ask by it), or null. */
  id: string | null;
  url: string;
  elo: number | null;
  eloRank: number | null;
  points: number | null;
  pointsRank: number | null;
  className: string | null;
  region: string | null;
  regionRank: number | null;
  main: string | null;
  /** OPK+, DEF+, NEU+, OVR+ (100 is average), and how many games they come from. */
  advanced: { opk: number; def: number; neutral: number; overall: number; games: number } | null;
};

const num = (v: unknown, max = 1e7): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
const rank = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && Number.isInteger(n) && n >= 1 ? n : null;
};
/** A short plain name (a region, a character, a class): nothing long or with control characters. */
const name = (v: unknown): string | null =>
  typeof v === "string" && v.trim() && v.length <= 60 && !/[\u0000-\u001f\u007f<>]/.test(v) ? v.trim() : null;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Lucky Stats' answer to players/resolve, or null when it isn't a player. */
export function parseLuckyPlayer(json: unknown): LuckyPlayer | null {
  const p = obj(obj(json)?.player);
  if (!p) return null;
  const id = typeof p.id === "string" || typeof p.id === "number" ? String(p.id) : "";
  // Their own link when it's on their site; otherwise made from their id; otherwise not a usable player.
  const url = typeof p.url === "string" && p.url.startsWith(`${LUCKY_SITE}/`) && p.url.length < 200 && !/[\s"'<>]/.test(p.url)
    ? p.url
    : /^\d{1,12}$/.test(id) ? `${LUCKY_SITE}/player/${id}` : null;
  if (!url) return null;
  const lucky = obj(p.luckyRank);
  const adv = obj(p.advancedStats);
  const stats = adv && [adv.opkPlus, adv.defPlus, adv.neutralPlus, adv.overallPlus].map((v) => num(v, 1000));
  const games = adv ? num(adv.games) : null;
  return {
    id: /^\d{1,12}$/.test(id) ? id : null,
    url,
    elo: num(p.elo, 5000),
    eloRank: rank(p.eloRank),
    points: num(lucky?.points),
    pointsRank: rank(lucky?.rank),
    className: name(obj(p.playerClass)?.name),
    region: name(p.primaryRegion),
    regionRank: rank(p.regionRank),
    main: name(p.mainCharacter),
    advanced: stats && stats.every((s) => s !== null) && games ? { opk: stats[0]!, def: stats[1]!, neutral: stats[2]!, overall: stats[3]!, games } : null,
  };
}

/** Whether there's anything worth a card: a rating or Lucky Rank points. */
export const luckyHasStats = (p: LuckyPlayer | null): p is LuckyPlayer => !!p && (p.elo !== null || p.points !== null);
