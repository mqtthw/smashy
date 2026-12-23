// Lunar Melee's best combos in Reels (round 1129, Matthew: "automatically gather impressive combos/clips from lunar melee
// replays and bring them to play on reels"). Lunar finds combos in every tournament game it holds (POST /api/clips);
// once a day Smashy's server asks for the month's biggest kill combos from tournaments (lib/lunarCombosFetch.ts), and
// Reels slips one in after every few clips for Melee viewers. Each plays in Smashy's own replay clip player: the
// game's file comes through Smashy's replay route (app/api/lunar/replay/[id], kept by the CDN for good) and is cut to
// the combo in the browser. Nothing is stored in Smashy's database, so combos have no likes or comments.
//
// Another site's data: every field is checked, and the names (what players typed into Slippi) go through Smashy's word
// filter. Pure: shared by the server and the browser.

import { characterKey } from "@/lib/characters";
import { isLunarReplayId } from "@/lib/lunar";
import { cleanPublicText } from "@/lib/wordFilter";

/** Melee's character numbers as Slippi writes them (its "external" ids), to their names. */
export const MELEE_CHARACTERS = [
  "Captain Falcon", "Donkey Kong", "Fox", "Mr. Game & Watch", "Kirby", "Bowser", "Link", "Luigi", "Mario", "Marth",
  "Mewtwo", "Ness", "Peach", "Pikachu", "Ice Climbers", "Jigglypuff", "Samus", "Yoshi", "Zelda", "Sheik", "Falco",
  "Young Link", "Dr. Mario", "Roy", "Pichu", "Ganondorf",
];
/** A Melee character's name from Slippi's number for it (null for one it doesn't have). */
export const meleeCharacterName = (id: number): string | null => MELEE_CHARACTERS[id] ?? null;
/** The legal stages' names by Slippi's stage numbers (others: no name shown). */
const STAGES: Record<number, string> = { 2: "Fountain of Dreams", 3: "Pokémon Stadium", 8: "Yoshi's Story", 28: "Dream Land", 31: "Battlefield", 32: "Final Destination" };

/** How many combos are kept, and at most how many from one player (so a few players can't fill Reels). */
export const COMBOS_KEPT = 40;
export const COMBOS_PER_PLAYER = 2;
/** Frames shown before the combo's first hit and after its last (60 a second), so it can be followed. */
export const LEAD_FRAMES = 45;
export const TAIL_FRAMES = 75;
/** A clip is never longer than this (the replay clips' own limit is 30 seconds). */
const MAX_FRAMES = 1800;

export type ComboSide = { name: string | null; character: string | null; characterName: string | null };
export type LunarCombo = {
  /** Lunar's clip id; the feed's id for it is lunarComboId(this). */
  id: string;
  replayId: string;
  /** The combo's first and last frames, in the replay's own frame numbers (the first is -123). */
  startFrame: number;
  endFrame: number;
  stage: string | null;
  startAt: string | null;
  attacker: ComboSide;
  victim: ComboSide;
  damage: number;
  hits: number;
  killed: boolean;
};

export const lunarComboId = (c: Pick<LunarCombo, "id">) => `lunar-${c.id}`;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const int = (v: unknown, min: number, max: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null);

/** A name players typed into Slippi, if it's fit to show (else null: the character's name is shown instead). */
export function comboName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const { text, flagged } = cleanPublicText(raw.slice(0, 40));
  return flagged || !text ? null : text;
}

function side(v: unknown): (ComboSide & { code: string | null }) | null {
  const r = obj(v);
  const id = int(r?.characterId, 0, MELEE_CHARACTERS.length - 1);
  if (!r || id === null) return null;
  const characterName = MELEE_CHARACTERS[id];
  return { name: comboName(r.displayName), character: characterKey(characterName), characterName, code: typeof r.connectCode === "string" ? r.connectCode.slice(0, 20) : null };
}

/** Lunar's answer (POST /api/clips, `results`) as combos fit for Reels: one-on-one kill combos, checked. */
export function parseLunarCombos(json: unknown): (LunarCombo & { attackerCode: string | null })[] {
  const results = obj(json)?.results;
  const out: (LunarCombo & { attackerCode: string | null })[] = [];
  for (const v of Array.isArray(results) ? results : []) {
    const r = obj(v);
    if (!r || r.type !== "combo" || r.infinite === true || r.cpu === true) continue;
    const id = r.id;
    if (typeof id !== "string" || !/^[0-9a-f]{24}$/.test(id) || !isLunarReplayId(r.replayId)) continue;
    const startFrame = int(r.startFrame, -123, 500_000);
    const endFrame = int(r.endFrame, -123, 500_000);
    if (startFrame === null || endFrame === null || endFrame <= startFrame || endFrame - startFrame + LEAD_FRAMES + TAIL_FRAMES > MAX_FRAMES) continue;
    const attacker = side(r.attacker);
    const victim = side(r.victim);
    const damage = typeof r.damage === "number" && Number.isFinite(r.damage) && r.damage > 0 && r.damage < 1000 ? r.damage : null;
    if (!attacker || !victim || damage === null) continue;
    const at = typeof r.startAt === "string" && !Number.isNaN(Date.parse(r.startAt)) ? r.startAt : null;
    const { code: attackerCode, ...a } = attacker;
    const { code: _victimCode, ...b } = victim;
    void _victimCode;
    out.push({
      id,
      replayId: r.replayId,
      startFrame,
      endFrame,
      stage: STAGES[int(r.stageId, 0, 400) ?? -1] ?? null,
      startAt: at,
      attacker: a,
      victim: b,
      damage,
      hits: int(r.moves, 1, 999) ?? 1,
      killed: r.didKill === true,
      attackerCode,
    });
  }
  return out;
}

/** The ones Reels shows: biggest first, at most COMBOS_PER_PLAYER from one player, COMBOS_KEPT in all. */
export function pickCombos(list: (LunarCombo & { attackerCode: string | null })[]): LunarCombo[] {
  const per = new Map<string, number>();
  const out: LunarCombo[] = [];
  for (const c of [...list].sort((x, y) => y.damage - x.damage)) {
    const who = c.attackerCode ?? `?${c.id}`;
    if ((per.get(who) ?? 0) >= COMBOS_PER_PLAYER) continue;
    per.set(who, (per.get(who) ?? 0) + 1);
    const { attackerCode: _code, ...combo } = c;
    void _code;
    out.push(combo);
    if (out.length >= COMBOS_KEPT) break;
  }
  return out;
}

/** The frames to cut from a replay that starts at `firstFrame` (as indexes into it), with a lead-in and a follow-through. */
export function comboSpan(c: Pick<LunarCombo, "startFrame" | "endFrame">, firstFrame: number, frames: number): { from: number; to: number } {
  const from = Math.max(0, c.startFrame - LEAD_FRAMES - firstFrame);
  const to = Math.min(frames - 1, c.endFrame + TAIL_FRAMES - firstFrame);
  return { from, to: Math.max(from, to) };
}

/**
 * Where combos go in a feed of `count` clips: one after every `every` clips (never first), as many as there are; with
 * `rest` (no more clips are coming), the ones left over come after the last clip. Returns the feed's order as indexes:
 * a number is a clip, `{ combo }` a combo.
 */
export function mixOrder(count: number, combos: number, every = 4, rest = false): (number | { combo: number })[] {
  const out: (number | { combo: number })[] = [];
  let used = 0;
  for (let i = 0; i < count; i++) {
    out.push(i);
    if ((i + 1) % every === 0 && used < combos) out.push({ combo: used++ });
  }
  while (rest && used < combos) out.push({ combo: used++ });
  return out;
}

// ---------- Saved as reels (round 1152) ----------

/** The reels table's row for a combo (lib/reels.ts syncLunarCombos): its feed id, Lunar's channel, the combo in `lunar`. */
export function comboReelRow(c: LunarCombo) {
  const who = (s: ComboSide) => s.name ?? s.characterName ?? "?";
  const seconds = (c.endFrame - c.startFrame + LEAD_FRAMES + TAIL_FRAMES) / 60;
  return {
    clip_id: lunarComboId(c),
    platform: "lunar",
    channel_login: "lunarmelee",
    channel_name: "Lunar Melee",
    // The English title (search and the clip's page title); the feed shows it in the viewer's language.
    title: `${who(c.attacker)}: a ${Math.round(c.damage)}% ${c.killed ? "kill " : ""}combo on ${who(c.victim)}`.slice(0, 200),
    game: "melee",
    view_count: 0,
    duration: Math.round(seconds * 10) / 10,
    thumbnail_url: null,
    video_id: null,
    vod_offset: null,
    created_at: c.startAt ?? new Date().toISOString(),
    fetched_at: new Date().toISOString(),
    lunar: c,
  };
}

/** What makes two combos the same one: the game and the moment in it. Not Lunar's id: it gives every combo a new id each time it rebuilds its list. */
export const comboKey = (c: Pick<LunarCombo, "replayId" | "startFrame" | "endFrame">) => `${c.replayId}|${c.startFrame}|${c.endFrame}`;

export type SavedCombo = { clip_id: string; hidden: boolean; like_count: number; lunar: unknown };

/**
 * What a refresh should do, given the combos already saved (oldest first): `fresh` are the fetched ones not saved yet, and
 * `repeats` the clip ids of saved copies to hide. The most liked copy stays, else the oldest. If an admin hid the one
 * that would stay, the rest are hidden with it, so it can't come back as a copy.
 */
export function sortCombos(saved: SavedCombo[], fetched: LunarCombo[]): { fresh: LunarCombo[]; repeats: string[] } {
  const kept = new Map<string, SavedCombo>();
  const repeats: string[] = [];
  for (const row of [...saved].sort((a, b) => b.like_count - a.like_count)) {
    const combo = readStoredCombo(row.lunar);
    if (!combo) continue;
    const key = comboKey(combo);
    if (!kept.has(key)) kept.set(key, row);
    else if (!row.hidden) repeats.push(row.clip_id);
  }
  const seen = new Set(kept.keys());
  const fresh = fetched.filter((c) => !seen.has(comboKey(c)) && seen.add(comboKey(c)));
  return { fresh, repeats };
}

const sideOf = (v: unknown): ComboSide | null => {
  const r = obj(v);
  if (!r) return null;
  const s = (x: unknown, n: number) => (typeof x === "string" && x.length <= n ? x : null);
  return { name: s(r.name, 40), character: s(r.character, 40), characterName: s(r.characterName, 40) };
};

/** A combo as saved in a reel's `lunar` column (checked again: it's read back from the database), or null. */
export function readStoredCombo(v: unknown): LunarCombo | null {
  const r = obj(v);
  if (!r || typeof r.id !== "string" || !/^[0-9a-f]{24}$/.test(r.id) || !isLunarReplayId(r.replayId)) return null;
  const startFrame = int(r.startFrame, -123, 500_000);
  const endFrame = int(r.endFrame, -123, 500_000);
  const attacker = sideOf(r.attacker);
  const victim = sideOf(r.victim);
  if (startFrame === null || endFrame === null || endFrame <= startFrame || !attacker || !victim) return null;
  return {
    id: r.id,
    replayId: r.replayId,
    startFrame,
    endFrame,
    stage: typeof r.stage === "string" ? r.stage.slice(0, 40) : null,
    startAt: typeof r.startAt === "string" ? r.startAt : null,
    attacker,
    victim,
    damage: typeof r.damage === "number" && Number.isFinite(r.damage) ? r.damage : 0,
    hits: int(r.hits, 1, 999) ?? 1,
    killed: r.killed === true,
  };
}
