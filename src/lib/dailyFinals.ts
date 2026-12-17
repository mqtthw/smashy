// The day's major's grand finals as the Arcade shows it (round 1176's picture; moved here in round 1179 so the
// Arcade's front page can show it on the Guess the major card too). Server only: reads the saved majors.
//
// The top two and their characters: the ones they played in the set where start.gg has them, otherwise each one's
// main at majors. It must be left out when either hides their stats, or when that can't be checked: `finalsDraft`
// gives the picture with the players to check, `finalsShown` the picture once they are checked.
import { characterName } from "./characters";
import { decidingFinal, finalsReplay, type FinalsSide } from "./finalsScene";
import type { GameKey } from "./games";
import { arcadePlayers, arcadeTopTwo } from "./historyFirsts";
import { stockIconUrl } from "./mainBadge";
import { finalsSets, mostPlayed, startggCharacterKey, tagOnly } from "./majorSets";

export type DailyFinals = { sides: [FinalsSide, FinalsSide]; fromSet: boolean; replay: string | null };
export type FinalsDraft = { finals: DailyFinals; ids: string[] };

export async function finalsDraft(game: GameKey, pick: { slug: string; game: string; top8: string[] }): Promise<FinalsDraft | null> {
  const [sets, players, topTwo] = await Promise.all([finalsSets().catch(() => null), arcadePlayers(game).catch(() => null), arcadeTopTwo(game).catch(() => null)]);
  const final = decidingFinal(sets ?? [], pick);
  const known = new Map((players ?? []).map((p) => [p.key, p]));
  // The top two's player keys, by the name this major's top 8 gives them.
  const keyOf = new Map(pick.top8.slice(0, 2).map((name, i) => [name.trim().toLowerCase(), topTwo?.[pick.slug]?.[i] ?? ""]));
  const two = (final ? [{ name: final.p1_name, id: final.p1_id, chars: final.p1_chars }, { name: final.p2_name, id: final.p2_id, chars: final.p2_chars }] : pick.top8.slice(0, 2).map((name) => ({ name, id: null, chars: null }))).map((p) => {
    const row = known.get(keyOf.get(tagOnly(p.name).toLowerCase()) ?? "");
    const main = row?.main ? characterName(game, row.main) : null;
    return { name: tagOnly(p.name), id: p.id ?? row?.playerId ?? null, played: mostPlayed(p.chars ?? []).slice(0, 2), main };
  });
  const fromSet = two.every((p) => p.played.length > 0);
  const sides = two.map((p): FinalsSide => {
    const characters = fromSet ? p.played : p.main ? [p.main] : [];
    return { name: p.name, characters, icons: characters.flatMap((c) => stockIconUrl({ game, character: startggCharacterKey(c) }) ?? []) };
  });
  if (two.length !== 2 || !sides.every((x) => x.characters.length)) return null;
  return {
    finals: { sides: sides as [FinalsSide, FinalsSide], fromSet, replay: game === "melee" && final ? finalsReplay(pick.slug, final.set_id) : null },
    ids: two.flatMap((p) => (p.id ? [p.id] : [])),
  };
}

/** The picture, or nothing when a finalist hides their stats or `hidden` (the players hiding theirs) couldn't be read. */
export const finalsShown = (draft: FinalsDraft | null, hidden: Set<string> | null): DailyFinals | null =>
  draft && hidden && !draft.ids.some((id) => hidden.has(id)) ? draft.finals : null;
