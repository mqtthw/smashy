// Which game a video is about, going by the ranked players its title names (round 1658).
//
// A stream called "BLITZBOX 2026 FT. ZAIN, PLUP, HBOX, WIZZROBE, MOKY" names no game. Its channel puts the same tags
// on every video ("super smash bros ultimate"), so Trending showed a Melee tournament under Ultimate. The players
// settle it. Their names come from the community's own rankings (lib/officialRankings.ts, read from SmashWiki):
// nothing here is Smashy's view of who is good.
import type { GameKey } from "./games";
import { OFFICIAL_RANKINGS } from "./officialRankings";

/** Rankings that end in this year or later: the players in this week's videos. Older lists mostly add tags that are ordinary words (Ken, Lucky, Wes). */
const SINCE = 2019;
/** Shorter tags (Axe, Tea, dvd) are too easily part of something else. */
const MIN_LENGTH = 4;
/**
 * Ranked tags a title can say without meaning the player: ordinary words, first names, characters, places, the
 * console. Left out, so "Fox vs Wario on Switch" isn't read as two Smash 64 players and a Project+ one.
 */
const ORDINARY = new Set([
  ...["aura", "salt", "slug"], // Melee
  ...["ally", "hurt", "light", "riddles", "shadic", "syrup", "void"], // Ultimate
  ...["anther", "blitz", "blue", "ellipsis", "not chris", "sothe", "switch", "the doctor"], // Project+
  ...["alvin", "fray", "prince", "robert", "tacos", "wario", "zero"], // Smash 64
  ...["adhd", "anti", "bike", "chia", "cody", "fino", "hoenn", "max power", "player-1"], // Brawl
]);
/** One player under two tags in the rankings: counted once. */
const SAME: Record<string, string> = { mang0: "mango", ibdw: "cody schwab" };
/** How titles shorten a tag. */
const SHORT: Record<string, string[]> = { hungrybox: ["hbox"], mew2king: ["m2k"] };
/** A title needs this many of a game's players, and more than of any other game. */
const ENOUGH = 2;

const pattern = (tag: string) => tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");

/** Each game's ranked players, one pattern a player: any of their spellings, as a whole word in any capitals. */
function rankedPlayers(): [GameKey, RegExp[]][] {
  const games = new Map<GameKey, Map<string, Set<string>>>();
  for (const ranking of OFFICIAL_RANKINGS) {
    if ((ranking.alsoYears?.at(-1) ?? ranking.year) < SINCE) continue;
    for (const [, name] of ranking.top) {
      const tag = name.toLowerCase();
      if (tag.length < MIN_LENGTH || ORDINARY.has(tag)) continue;
      const players = games.get(ranking.game) ?? new Map<string, Set<string>>();
      games.set(ranking.game, players);
      const player = SAME[tag] ?? tag;
      const spellings = players.get(player) ?? new Set<string>();
      players.set(player, spellings);
      spellings.add(tag);
      for (const short of SHORT[tag] ?? []) spellings.add(short);
      // "Morsecode762" is "MORSECODE" in a title.
      const bare = tag.replace(/\d+$/, "");
      if (bare !== tag && bare.length >= 6) spellings.add(bare);
    }
  }
  return [...games].map(([game, players]) => [game, [...players.values()].map((spellings) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...spellings].map(pattern).join("|")})(?![\\p{L}\\p{N}])`, "iu"))]);
}

const PLAYERS = rankedPlayers();

/**
 * The game whose ranked players a title names: at least two of them, and more than of any other game. Null when the
 * names don't settle it ("Nairo vs Dabuz" is two Ultimate players and two Brawl players).
 */
export function playersGame(title: string): GameKey | null {
  const text = title.normalize("NFKC");
  let game: GameKey | null = null;
  let most = 0;
  let tied = false;
  for (const [g, players] of PLAYERS) {
    const named = players.filter((re) => re.test(text)).length;
    if (named > most) [game, most, tied] = [g, named, false];
    else if (named === most) tied = true;
  }
  return most >= ENOUGH && !tied ? game : null;
}
