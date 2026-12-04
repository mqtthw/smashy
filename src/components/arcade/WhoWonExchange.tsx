"use client";
// Who won the exchange? (the Arcade, lib/exchangeQuiz.ts has the rules): a few seconds of neutral from a real
// tournament game on Lunar Melee, stopped just before someone wins it with a hit. Pick who lands it; then it plays
// out. The quiz itself (the games, the clip, the score) is shared with the other replay games: replayQuiz.tsx.
import { useCallback } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { ReplayQuiz, nameOf, playerOf, type Asked } from "@/components/arcade/replayQuiz";
import { characterKey } from "@/lib/characters";
import { useT } from "@/lib/i18n/client";
import { exchangeQuestions, type ExchangeQuestion } from "@/lib/exchangeQuiz";
import { meleeCharacterName } from "@/lib/lunarCombos";
import type { Watch } from "@/lib/replayWatch";

/** At most this many questions from one game. */
const PER_GAME = 3;

export default function WhoWonExchange() {
  const t = useT();
  const make = useCallback((w: Watch) => exchangeQuestions(w, Math.random, PER_GAME), []);
  const ask = (q: ExchangeQuestion, clip: Watch): Asked<string> => {
    const side = (port: number) => {
      const name = meleeCharacterName(playerOf(clip, port)?.character ?? -1);
      const key = name === "Ice Climbers" ? "ice-climbers" : name ? characterKey(name) : null;
      return (
        <span className="inline-flex items-center justify-center gap-2">
          {key && <CharacterIcon game="melee" character={key} size={24} />}
          <span className="min-w-0 break-words">{nameOf(clip, port)}</span>
        </span>
      );
    };
    return {
      question: t("history.arcade.exchange.q"),
      choices: q.ports.map((port) => ({ key: String(port), label: side(port) })),
      answer: String(q.winner),
      why: t("history.arcade.exchange.why", { player: nameOf(clip, q.winner) }),
    };
  };
  return (
    <ReplayQuiz
      look={GAME_LOOK.exchange}
      best="arcade.exchange.best"
      path="/arcade/exchange"
      how="history.arcade.exchange.how"
      ranks={["history.arcade.exchange.rank.top", "history.arcade.exchange.rank.good", "history.arcade.exchange.rank.low"]}
      make={make}
      ask={ask}
    />
  );
}
