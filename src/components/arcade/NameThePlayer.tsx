"use client";
// Name the player (the Arcade, lib/namePlayer.ts has the rules): a few seconds of a top player's real game from Lunar
// Melee, playing round, the names hidden; pick who it is from four. The answer links to their Smashy page. The quiz
// itself (the clip, the score) is shared with the other replay games: replayQuiz.tsx; this one finds its games by
// the player's own connect code instead of at random.
import Link from "next/link";
import { useCallback } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { ReplayQuiz, type Asked, type GameSource } from "@/components/arcade/replayQuiz";
import { useT } from "@/lib/i18n/client";
import { fetchLunarReplay } from "@/lib/lunar";
import { askLunar, gamesUrl, parseLunarGames, type LunarGameRow } from "@/lib/lunarBrowse";
import { meleeCharacterName } from "@/lib/lunarCombos";
import { nameQuestion, type NameQuestion } from "@/lib/namePlayer";
import { NAME_PLAYERS } from "@/lib/namePlayer.data";
import type { Watch } from "@/lib/replayWatch";

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/**
 * A one-on-one game of a listed player picked at random (one of their first three pages of games), read for watching.
 * Lunar has their codes only on netplay, where top players often play other characters for fun: only games on a
 * character they've played in major top 8s are used, so it's them as people know them.
 */
const playerGame: GameSource = async (seen) => {
  for (let tries = 0; tries < 4; tries++) {
    const who = pick(NAME_PLAYERS);
    const url = gamesUrl({ player: pick(who.codes) }, 1 + Math.floor(Math.random() * 3));
    if (!url) continue;
    const onMain = (g: LunarGameRow) => g.sides.some((s) => s.code && who.codes.includes(s.code.toUpperCase()) && s.characterName && who.characters.includes(s.characterName));
    const games = parseLunarGames(await askLunar(url)).games.filter((g) => !seen.has(g.replayId) && g.sides.every((s) => s.character) && onMain(g));
    if (!games.length) continue;
    const game = pick(games);
    seen.add(game.replayId);
    const { readForWatching } = await import("@/lib/replayWatch");
    const r = await readForWatching(await fetchLunarReplay(game.replayId));
    return "watch" in r ? { game, watch: r.watch } : null;
  }
  throw new Error("no games");
};

export default function NameThePlayer() {
  const t = useT();
  const make = useCallback((w: Watch, rand: () => number) => {
    const q = nameQuestion(w, meleeCharacterName, rand);
    return q ? [q] : [];
  }, []);
  const ask = (q: NameQuestion): Asked<string> => ({
    question: t("history.arcade.name.q", { who: q.names[q.port] }),
    choices: q.choices.map((p) => ({ key: String(p.id), label: p.tag })),
    answer: String(q.answer.id),
    why: (
      <>
        {t("history.arcade.name.why", { player: q.answer.tag })}{" "}
        <Link href={`/players/${q.answer.id}`} className="text-brand underline">{t("history.arcade.name.page", { player: q.answer.tag })}</Link>
      </>
    ),
  });
  return (
    <ReplayQuiz
      look={GAME_LOOK.name}
      best="arcade.name.best"
      path="/arcade/name"
      how="history.arcade.name.how"
      ranks={["history.arcade.name.rank.top", "history.arcade.name.rank.good", "history.arcade.name.rank.low"]}
      make={make}
      ask={ask}
      source={playerGame}
      finding="history.arcade.name.finding"
    />
  );
}
