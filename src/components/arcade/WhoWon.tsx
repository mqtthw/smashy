"use client";
// Who won this set? (the Arcade): ten real finals sets from majors, one at a time, the two players facing
// each other across a "VS" with the characters they played. Pick the winner, see the score, and get a score
// out of ten at the end, greeted by how it went. "Play again" asks the server for ten more. The best score is
// kept in this browser.
import Icon from "@/components/ui/Icon";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { AnswerKeys, Confetti, KeyNum, Pips, Reveal, Missed } from "@/components/arcade/ArcadeBits";
import NewTab from "@/components/ui/NewTab";
import { Land, NextGame, shareResult } from "@/components/arcade/play";
import { setsRank, setsShare, type ArcadeSet, type SetSide, type SetsRank } from "@/lib/arcade";
import { challengeCode } from "@/lib/arcadeChallenge";
import { GAMES, type GameKey } from "@/lib/games";
import type { MessageKey } from "@/lib/i18n/base";
import { hitSpark } from "@/lib/hitSpark";
import { useT } from "@/lib/i18n/client";
import { useStoredState } from "@/lib/useStoredState";

const RANK: Record<SetsRank, MessageKey> = { perfect: "history.arcade.sets.rank.perfect", top8: "history.arcade.sets.rank.top8", pools: "history.arcade.sets.rank.pools", out: "history.arcade.sets.rank.out" };

export default function WhoWon({ sets, seed, game, toBeat }: { sets: ArcadeSet[]; /** round 1369: what this round was dealt from, and a friend's score on it when it came from their link. */ seed: number; game: GameKey | null; toBeat: number | null }) {
  const t = useT();
  const router = useRouter();
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [picked, setPicked] = useState<"a" | "b" | null>(null);
  const [bestStored, setBest] = useStoredState("arcade.sets.best", "0");
  const best = Number(bestStored) || 0;
  const at = Math.min(picked ? answers.length - 1 : answers.length, sets.length - 1);
  const set = sets[at];
  const finished = answers.length >= sets.length && !picked;
  const score = answers.filter(Boolean).length;
  const sides = useRef<HTMLDivElement>(null);
  const said = useId();
  const pick = (side: "a" | "b") => {
    if (picked) return;
    if (side === set.winner) hitSpark(sides.current?.querySelectorAll("button")[side === "a" ? 0 : 1]);
    const next = [...answers, side === set.winner];
    setPicked(side);
    setAnswers(next);
    if (next.length >= sets.length && next.filter(Boolean).length > best) setBest(String(next.filter(Boolean).length));
  };
  const share = () => shareResult(`${t("history.arcade.sets.title")}\n${setsShare(answers)}\nhttps://smashy.gg/arcade/sets`, t("ui.copied"), t("ui.shareFailed"));
  const challenge = () => {
    const code = challengeCode({ game: "melee", hard: false, hits: false, seed, score });
    return shareResult(`${t("history.arcade.ch.text", { title: t("history.arcade.sets.title"), n: score, total: sets.length })}\nhttps://smashy.gg/arcade/sets?${game ? `game=${game}&` : ""}c=${code}`, t("history.arcade.ch.copied"), t("ui.shareFailed"));
  };
  // Round 1625: the score card stays until the ten new sets are here (they come with a new seed, which starts this
  // afresh). It used to go at once, and the first of the old sets showed again until they came.
  const [dealing, startDealing] = useTransition();
  const again = () =>
    startDealing(() => {
      if (toBeat !== null) router.push(`/arcade/sets${game ? `?game=${game}` : ""}`); // off the friend's link
      else router.refresh(); // ten new sets
    });
  if (finished) {
    const rank = setsRank(score, answers.length);
    return (
      // Round 972: a score card like the quizzes' end screen.
      <div className="arcade-pop arcade-start relative flex flex-col gap-4 p-4 sm:p-5" role="status" style={{ "--tile": GAME_LOOK.sets.color } as React.CSSProperties}>
        {(rank === "perfect" || rank === "top8") && <Confetti />}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-5xl font-black italic tabular-nums leading-none"><span className="arcade-bump">{score}</span><span className="text-2xl text-muted">/{answers.length}</span></p>
            <p className="mt-1 text-lg font-bold">{t(RANK[rank])}</p>
          </div>
          <Pips results={answers} total={answers.length} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={again} disabled={dealing} aria-busy={dealing} autoFocus className="arcade-promo-btn arcade-start-play">{t("history.arcade.hl.again")} <Icon name="arrowRight" /></button>
          <span className="arcade-start-best"><Icon name="star" filled /> {t("history.arcade.sets.best", { n: Math.max(best, score), total: answers.length })}</span>
          <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
          <button type="button" onClick={challenge} className="btn btn-md btn-outline">{t("history.arcade.ch.send")}</button>
          <NextGame after="/arcade/sets" />
        </div>
        {toBeat !== null && <p className="text-sm font-semibold">{t(score > toBeat ? "history.arcade.ch.won" : score === toBeat ? "history.arcade.ch.tied" : "history.arcade.ch.lost", { n: toBeat, total: sets.length })}</p>}
        {/* round 1366: the sets got wrong, their scores, and their brackets. */}
        <Missed
          items={sets.flatMap((s, i) => (answers[i] === false ? [{ q: `${s.major}${s.major.includes(String(s.year)) ? "" : ` (${s.year})`} · ${s.round}`, lines: [`${s.a.name} ${s.a.score} – ${s.b.score} ${s.b.name}`], href: s.href, link: t("history.arcade.sets.bracket") }] : []))}
        />
      </div>
    );
  }
  const side = (key: "a" | "b", s: SetSide) => {
    const state = !picked ? "" : key === set.winner ? "arcade-right" : key === picked ? "arcade-wrong" : "";
    return (
      <button type="button" onClick={() => pick(key)} disabled={picked !== null} className={`arcade-side arcade-pop card arcade-answer flex min-h-28 min-w-0 flex-col items-center justify-center gap-2 p-2.5 text-center sm:min-h-32 sm:p-4 ${state}`}>
        {s.icons.length > 0 && (
          <span className="flex items-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- small stock icons */}
            {s.icons.map((src) => <img key={src} src={src} alt="" width={28} height={28} className="h-7 w-7 object-contain" />)}
          </span>
        )}
        <span className="break-words text-base font-bold leading-tight sm:text-lg">{s.name}</span>
        {s.characters.length > 0 && <span className="text-meta text-muted">{s.characters.join(", ")}</span>}
        {picked && <span className="arcade-bump text-3xl font-black italic tabular-nums">{s.score}</span>}
        {!picked && <KeyNum n={key === "a" ? 1 : 2} />}
      </button>
    );
  };
  return (
    <div className="flex flex-col gap-4" style={{ "--tile": GAME_LOOK.sets.color } as React.CSSProperties}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta font-semibold text-muted">{t("history.arcade.sets.progress", { n: at + 1, total: sets.length })}</p>
        <Pips results={answers} total={sets.length} />
      </div>
      {toBeat !== null && answers.length === 0 && <p className="text-sm font-semibold">{t("history.arcade.ch.intro", { n: toBeat, total: sets.length })}</p>}
      <div className="flex flex-col gap-1">
        <Land key={set.id} as="h2" on={answers.length > 0} className="title-plain text-lg font-bold">{set.major}{!set.major.includes(String(set.year)) && ` (${set.year})`}</Land>
        <p className="text-sm text-muted">{GAMES[set.game].short} · {set.round}</p>
      </div>
      <div key={set.id} ref={sides} className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-1.5 sm:gap-3">
        {!picked && <AnswerKeys keys={["a", "b"] as const} pick={pick} />}
        {side("a", set.a)}
        <span aria-hidden="true" className="arcade-vs">VS</span>
        {side("b", set.b)}
      </div>
      {picked && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p id={said} className="text-sm font-semibold">{answers.at(-1) ? t("history.arcade.hl.right") : t("history.arcade.sets.wrong")} {t("history.arcade.sets.thisSet", { winner: set[set.winner].name, round: set.round })}</p>
          <button type="button" onClick={() => setPicked(null)} autoFocus aria-describedby={said} className="btn btn-md btn-inverse">{t(answers.length >= sets.length ? "history.arcade.sets.results" : "history.arcade.hl.next")}</button>
          {/* The tournament itself, to check a result that looks wrong (round 956: a winners final lost by the player
              who went on to win the tournament). A new tab, so the round isn't lost. */}
          <a href={set.href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-brand">{t("history.arcade.sets.bracket")}&nbsp;<Icon name="external" /><NewTab /></a>
        </Reveal>
      )}
    </div>
  );
}
