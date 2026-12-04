// Games from Lunar Melee (round 1111, Matthew: "Lunar replays"; docs/research-2026-12-02-melee-sites.md). Lunar
// (lunarmelee.com) is a free, public archive of Slippi replays with an open API (no key; browsers may call it). Where
// it has a tournament set's games, linked by the set's start.gg number, Smashy's set page offers them and
// /replays/watch plays one back in Smashy's own player. Which games a set has, the visitor's browser asks Lunar
// directly (its API allows that). The game file itself can't be read that way (Lunar's download redirects to an
// address that doesn't allow other sites' pages to read it), so it comes through Smashy's own small route,
// app/api/lunar/replay/[id], which passes the file on and lets the CDN keep it for good (a replay never changes).
// Nothing is stored in Smashy's database. Lunar asks for a credit where its data is shown and for gentle use (its
// "Fair use"): each set is asked for once a page, each game once ever per CDN region.
//
// Its answers are another site's data: every field is checked before it's used, and ids are checked before they go
// into an address.

export const LUNAR_API = "https://api.lunarmelee.com";
export const LUNAR_SITE = "https://www.lunarmelee.com";

/** A Lunar replay id: 24 hex characters. */
export const isLunarReplayId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{24}$/.test(s);
/** A Lunar set id: "sgg-" and a start.gg set number, or "dir-" and Lunar's own. */
export const isLunarSetId = (s: unknown): s is string => typeof s === "string" && /^(sgg-\d{1,12}|dir-[0-9a-f]{8,40})$/.test(s);

/** The Lunar id a Smashy set would have: only start.gg sets with a plain number have one. */
export function lunarSetId(source: string, setId: string): string | null {
  return source === "startgg" && /^\d{1,12}$/.test(setId) ? `sgg-${setId}` : null;
}

export type LunarGame = { replayId: string; n: number; winner: 0 | 1 | null };
export type LunarSet = { id: string; tournament: string | null; round: string | null; players: [string, string] | null; games: LunarGame[] };

/** A set as Lunar answers it (GET /api/sets/{id}), keeping only what's used and only what has the right shape. Null when it isn't a set with games. */
export function parseLunarSet(json: unknown): LunarSet | null {
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;
  if (!isLunarSetId(o._id) || !Array.isArray(o.games)) return null;
  const games: LunarGame[] = [];
  for (const g of o.games) {
    if (!g || typeof g !== "object") continue;
    const { replayId, n, winner } = g as Record<string, unknown>;
    if (!isLunarReplayId(replayId)) continue;
    games.push({ replayId, n: typeof n === "number" && n >= 1 && n <= 99 ? Math.floor(n) : games.length + 1, winner: winner === 0 || winner === 1 ? winner : null });
  }
  if (!games.length) return null;
  games.sort((a, b) => a.n - b.n);
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : null);
  const names = Array.isArray(o.players) ? o.players.map((p) => (p && typeof p === "object" ? text((p as Record<string, unknown>).name) : null)) : [];
  const tournament = o.tournament && typeof o.tournament === "object" ? text((o.tournament as Record<string, unknown>).name) : null;
  return { id: o._id, tournament, round: text(o.round), players: names.length === 2 && names[0] && names[1] ? [names[0], names[1]] : null, games };
}

const sets = new Map<string, Promise<LunarSet | null>>();
/** A set's games on Lunar, or null when Lunar has none for it. Asked once a page. Rejects when Lunar can't be reached. */
export function fetchLunarSet(id: string): Promise<LunarSet | null> {
  if (!isLunarSetId(id)) return Promise.resolve(null);
  let got = sets.get(id);
  if (!got) {
    got = fetch(`${LUNAR_API}/api/sets/${id}`, { headers: { accept: "application/json" } }).then(async (r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`Lunar answered ${r.status}`);
      return parseLunarSet(await r.json());
    });
    // A failure isn't kept: the next ask tries again.
    got.catch(() => sets.delete(id));
    sets.set(id, got);
  }
  return got;
}

/** The biggest replay taken (a long game is about 6 MB; the player's own limit for a dropped file is 30 MB). */
export const LUNAR_MAX_BYTES = 30 * 1024 * 1024;

/** One game's .slp file from Lunar, through Smashy's route (see the header). */
export async function fetchLunarReplay(id: string): Promise<ArrayBuffer> {
  if (!isLunarReplayId(id)) throw new Error("Not a Lunar replay id");
  const r = await fetch(`/api/lunar/replay/${id}`);
  if (!r.ok || !r.body) throw new Error(`The replay route answered ${r.status}`);
  // The route sends the file gzipped (as a file, not as an encoding the browser undoes by itself).
  const bytes = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  if (bytes.byteLength > LUNAR_MAX_BYTES) throw new Error("That replay is too big");
  return bytes;
}

/** Smashy's player on one of Lunar's games; with `setId`, the set's other games are offered beside it. */
export function lunarWatchPath(replayId: string, setId?: string | null): string {
  return `/replays/watch?lunar=${replayId}${setId && isLunarSetId(setId) ? `&set=${setId}` : ""}`;
}

/** What the player's address asks for: a Lunar game, and maybe the set it's from. Null when it asks for none (or the ids aren't Lunar's). */
export function lunarFromSearch(search: string): { replayId: string; setId: string | null } | null {
  const q = new URLSearchParams(search);
  const replayId = q.get("lunar");
  if (!isLunarReplayId(replayId)) return null;
  const setId = q.get("set");
  return { replayId, setId: isLunarSetId(setId) ? setId : null };
}
