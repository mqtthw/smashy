// A finished Melee event as Lucky Stats describes it (round 1116, lib/luckyStats.ts): its tier, the field's average
// rating, upsets, and the top of its standings with each player's rating, rating change and performance rating, read
// from GET /api/v1/events/resolve. Another site's data: every field is checked, anything odd is left out. Pure.
import { LUCKY_SITE } from "@/lib/luckyStatsPlayer";

export type LuckyStanding = { place: number; tag: string; url: string | null; elo: number | null; delta: number | null; tpr: number | null };
export type LuckyEvent = {
  url: string;
  entrants: number | null;
  /** "Supermajor", "Major"…: Lucky Stats' own tier names, made readable. */
  tier: string | null;
  avgRating: number | null;
  sets: number | null;
  upsets: number | null;
  standings: LuckyStanding[];
};

/** How many standings to ask for: Lucky Stats allows up to 32, and the biggest gains are found among them. */
export const LUCKY_STANDINGS = 32;

const num = (v: unknown, min = 0, max = 1e7): number | null => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
const whole = (v: unknown): number | null => {
  const n = num(v, 1);
  return n !== null && Number.isInteger(n) ? n : null;
};
const text = (v: unknown, max = 60): string | null =>
  typeof v === "string" && v.trim() && v.length <= max && !/[\u0000-\u001f\u007f<>]/.test(v) ? v.trim() : null;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
/** A link on Lucky Stats' own site, or null. */
const luckyUrl = (v: unknown): string | null =>
  typeof v === "string" && v.startsWith(`${LUCKY_SITE}/`) && v.length < 200 && !/[\s"'<>]/.test(v) ? v : null;

/** "SUPERMAJOR" → "Supermajor", "SUPER_REGIONAL" → "Super regional". */
export function tierName(v: unknown): string | null {
  const t = text(v, 30);
  if (!t || !/^[A-Za-z_ -]+$/.test(t)) return null;
  const words = t.replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function standing(v: unknown): LuckyStanding | null {
  const r = obj(v);
  const place = whole(r?.placement);
  const tag = text(r?.gamerTag) ?? text(r?.entrantName);
  if (!r || !place || !tag) return null;
  return {
    place,
    tag,
    url: luckyUrl(r.playerUrl),
    elo: num(r.elo, 0, 5000),
    delta: num(r.eloDelta, -1000, 1000),
    tpr: num(obj(r.performance)?.tpr, 0, 5000),
  };
}

/** Lucky Stats' answer to events/resolve, or null when it isn't an event. */
export function parseLuckyEvent(json: unknown): LuckyEvent | null {
  const e = obj(obj(json)?.event);
  if (!e) return null;
  const id = typeof e.id === "string" || typeof e.id === "number" ? String(e.id) : "";
  const url = luckyUrl(e.url) ?? (/^\d{1,12}$/.test(id) ? `${LUCKY_SITE}/event/${id}` : null);
  if (!url) return null;
  const tier = obj(e.rankingTier);
  const stats = obj(e.stats);
  const rows = obj(e.standings)?.rows;
  const standings = (Array.isArray(rows) ? rows.slice(0, LUCKY_STANDINGS).map(standing) : [])
    .filter((s): s is LuckyStanding => s !== null)
    .sort((a, b) => a.place - b.place);
  return {
    url,
    entrants: whole(e.numEntrants),
    tier: tierName(tier?.tier),
    avgRating: num(tier?.avgGlickoScore, 0, 5000),
    sets: num(stats?.setCount),
    upsets: num(stats?.upsetCount),
    standings,
  };
}

/** Whether there's anything worth a card: standings with ratings, or the field's average. */
export const luckyEventHasStats = (e: LuckyEvent | null): e is LuckyEvent =>
  !!e && (e.avgRating !== null || e.standings.some((s) => s.elo !== null));

/** The `n` players in the standings who gained the most rating here (only gains). */
export function biggestGains(e: LuckyEvent, n = 3): LuckyStanding[] {
  return e.standings
    .filter((s) => s.delta !== null && s.delta > 0)
    .sort((a, b) => b.delta! - a.delta! || a.place - b.place)
    .slice(0, n);
}

/** The Lucky Stats query for a Smashy bracket source and event id, or null when it isn't one Lucky Stats takes. */
export function luckyEventQuery(source: string, eventId: string): string | null {
  if (source === "startgg" && /^\d{1,12}$/.test(eventId)) return `startgg_event_id=${eventId}`;
  if (source === "parrygg" && /^[0-9a-f-]{36}$/i.test(eventId)) return `parrygg_event_id=${eventId.toLowerCase()}`;
  return null;
}
