"use client";
// Call the punish (the Arcade, lib/punishQuiz.ts has the rules): a real tournament game from Lunar Melee plays in
// Smashy's replay player and stops just after someone lands an opening hit. Pick the move they hit with next; then the
// rest plays out. Since round 1174 it also stops just after a move misses and asks what it was punished with. The quiz itself (the games, the clip, the score) is shared with the other replay games: replayQuiz.tsx.
import { useCallback } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { ReplayQuiz, nameOf, type Asked } from "@/components/arcade/replayQuiz";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { punishQuestions, type MissMove, type PunishAnswer, type PunishQuestion } from "@/lib/punishQuiz";
import type { Watch } from "@/lib/replayWatch";

/** At most this many questions from one game. */
const PER_GAME = 3;

export const MOVE_NAME: Record<PunishAnswer | MissMove, MessageKey> = {
  grab: "history.arcade.mv.grab", dashGrab: "history.arcade.mv.dashGrab",
  jab: "history.arcade.mv.jab", dashAttack: "history.arcade.mv.dashAttack", ftilt: "history.arcade.mv.ftilt", utilt: "history.arcade.mv.utilt", dtilt: "history.arcade.mv.dtilt",
  fsmash: "history.arcade.mv.fsmash", usmash: "history.arcade.mv.usmash", dsmash: "history.arcade.mv.dsmash",
  nair: "history.arcade.mv.nair", fair: "history.arcade.mv.fair", bair: "history.arcade.mv.bair", uair: "history.arcade.mv.uair", dair: "history.arcade.mv.dair",
  neutralB: "history.arcade.punish.mv.neutralB", sideB: "history.arcade.punish.mv.sideB", upB: "history.arcade.punish.mv.upB", downB: "history.arcade.punish.mv.downB",
  fthrow: "history.arcade.punish.mv.fthrow", bthrow: "history.arcade.punish.mv.bthrow", uthrow: "history.arcade.punish.mv.uthrow", dthrow: "history.arcade.punish.mv.dthrow",
};

export default function CallThePunish() {
  const t = useT();
  const make = useCallback((w: Watch, rand: () => number) => punishQuestions(w, rand, PER_GAME), []);
  const ask = (q: PunishQuestion, clip: Watch): Asked<PunishAnswer> => {
    const who = { player: nameOf(clip, q.attacker), victim: nameOf(clip, q.victim) };
    return {
      question: q.missed ? t("history.arcade.punish.qMiss", { ...who, move: t(MOVE_NAME[q.missed]) }) : q.grabbed ? t("history.arcade.punish.qGrab", who) : q.opener ? t("history.arcade.punish.q", { ...who, move: t(MOVE_NAME[q.opener]) }) : t("history.arcade.punish.qHit", who),
      choices: q.choices.map((m) => ({ key: m, label: <span className="capitalize">{t(MOVE_NAME[m])}</span> })),
      answer: q.answer,
      why: t("history.arcade.punish.why", { player: who.player, move: t(MOVE_NAME[q.answer]) }),
    };
  };
  return (
    <ReplayQuiz
      look={GAME_LOOK.punish}
      best="arcade.punish.best"
      path="/arcade/punish"
      how="history.arcade.punish.how"
      ranks={["history.arcade.punish.rank.top", "history.arcade.punish.rank.good", "history.arcade.punish.rank.low"]}
      make={make}
      ask={ask}
    />
  );
}
