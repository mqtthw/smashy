// Which Melee majors have their grand finals' replays on Lunar Melee (round 1176, for Guess the major's footage).
//
// Reads a list of grand finals sets (one line or comma-separated: "<major slug>:<start.gg set id>:<g or r>", r for a
// bracket reset), asks Lunar for each (GET /api/sets/sgg-<id>, one every 2.2 seconds: Lunar's fair use is 30 searches a
// minute), and writes src/lib/lunarFinals.data.ts: for each major Lunar has, the last game of its deciding set.
//
// The list comes from Smashy's database (Supabase SQL editor, read only):
//   select string_agg(major_slug || ':' || set_id || ':' || (case when round ilike '%reset%' then 'r' else 'g' end), ',')
//   from major_sets where game = 'melee' and round ilike 'grand final%' and p1_score >= 0 and p2_score >= 0 and set_id ~ '^[0-9]+$';
//
//   node tools/lunar-finals/build.mjs <list file>
import { readFileSync, writeFileSync } from "node:fs";

const rows = readFileSync(process.argv[2], "utf8").split(/[\s,]+/).filter(Boolean).map((r) => {
  const cut = r.lastIndexOf(":"), cut2 = r.lastIndexOf(":", cut - 1);
  return { slug: r.slice(0, cut2), set: r.slice(cut2 + 1, cut), reset: r.slice(cut + 1) === "r" };
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (v) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
const found = new Map();
let asked = 0;
for (const row of rows) {
  if (!/^\d{1,12}$/.test(row.set)) continue;
  if (asked++) await sleep(2200);
  let json = null;
  try {
    const r = await fetch(`https://api.lunarmelee.com/api/sets/sgg-${row.set}`, { headers: { accept: "application/json" } });
    if (r.status === 404) continue;
    if (!r.ok) throw new Error(`Lunar answered ${r.status}`);
    json = await r.json();
  } catch (e) {
    console.error(`${row.slug} ${row.set}: ${e.message}`);
    continue;
  }
  const games = (Array.isArray(json?.games) ? json.games : []).filter((g) => /^[0-9a-f]{24}$/.test(g?.replayId ?? "") && typeof g.n === "number").sort((a, b) => a.n - b.n);
  const players = (Array.isArray(json?.players) ? json.players : []).map((p) => text(p?.name)).filter(Boolean);
  if (!games.length || players.length !== 2) continue;
  const entry = { set: `sgg-${row.set}`, replay: games.at(-1).replayId, games: games.length, players, reset: row.reset };
  const list = found.get(row.slug) ?? [];
  list.push(entry);
  found.set(row.slug, list);
  console.log(`${row.slug}: ${players.join(" vs ")} (${games.length} games${row.reset ? ", reset" : ""})`);
}
// One per major: the reset when there was one (it decided the tournament), else the grand final. A major with several
// brackets keeps them all; the game picks the one whose players are the major's top two.
const out = {};
for (const [slug, list] of [...found].sort((a, b) => a[0].localeCompare(b[0]))) {
  const resets = list.filter((e) => e.reset);
  out[slug] = (resets.length ? resets : list).map(({ set, replay, games, players }) => ({ set, replay, games, players }));
}
const body = `// Made by tools/lunar-finals/build.mjs: the Melee majors whose grand finals are on Lunar Melee, with the last game
// of the deciding set (the bracket reset when there was one). Don't edit by hand: run the tool again.
export type LunarFinal = { set: string; replay: string; games: number; players: [string, string] };
export const LUNAR_FINALS: Record<string, LunarFinal[]> = ${JSON.stringify(out, null, 1)};
`;
writeFileSync(new URL("../../src/lib/lunarFinals.data.ts", import.meta.url), body);
console.log(`${Object.keys(out).length} majors of ${new Set(rows.map((r) => r.slug)).size} written (${asked} asked)`);
