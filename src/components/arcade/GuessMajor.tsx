"use client";
// Guess the major (the Arcade's daily puzzle): a real top 8, five tries to name the tournament. Each wrong
// guess says whether the answer was later or earlier and bigger or smaller. The guesses and the streak of
// solved days are kept in this browser only, so the day's puzzle is still there after a reload; nothing is
// sent to Smashy. Round 945 made it move: guesses pop in, hints flip, a miss shakes, a win throws confetti.
import Icon, { type IconName } from "@/components/ui/Icon";
import Link from "next/link";
import { useMemo, useState } from "react";
import ArcadeBoard from "@/components/arcade/ArcadeBoard";
import { puzzleScore } from "@/lib/arcadeScores";
import GuessBox from "@/components/arcade/GuessBox";
import { Land, shareResult, useShowLast } from "@/components/arcade/play";
import { Confetti, NextPuzzle, Pips } from "@/components/arcade/ArcadeBits";
import { MAJOR_TRIES, addResult, majorHint, savedGaveUp, savedGuesses, shareSquares, type Compare, type MajorOption } from "@/lib/arcade";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import type { GameKey } from "@/lib/games";
import FinalsFaceOff from "@/components/arcade/FinalsFaceOff";
import FinalsVideo from "@/components/arcade/FinalsVideo";
import OtherDaily from "@/components/arcade/OtherDaily";
import type { FinalsSide } from "@/lib/finalsScene";
import type { FinalsVideo as Video } from "@/lib/finalsVideo";
import { useDailyGuesses, useDailyStats } from "@/components/arcade/useDaily";

const PLACES = [1, 2, 3, 4, 5, 5, 7, 7];
const YEAR: Record<Compare, MessageKey> = { higher: "history.arcade.major.later", lower: "history.arcade.major.earlier", same: "history.arcade.major.sameYear" };
const SIZE: Record<Compare, MessageKey> = { higher: "history.arcade.major.bigger", lower: "history.arcade.major.smaller", same: "history.arcade.major.sameSize" };
const ARROW: Record<Compare, IconName> = { higher: "arrowUp", lower: "arrowDown", same: "check" };
const chip = (same: boolean) => `arcade-flip badge border font-normal ${same ? "border-success text-success" : "border-line"}`;
const at = (i: number) => ({ "--i": i }) as React.CSSProperties;

export default function GuessMajor({ day, game, gameLabel, top8, answer, answerHref, options, finals, video }: { video: Video | null; finals: { sides: [FinalsSide, FinalsSide]; fromSet: boolean; replay: string | null } | null; day: number; game: GameKey; gameLabel: string; top8: string[]; answer: MajorOption; answerHref: string; options: MajorOption[] }) {
  const t = useT();
  const [stored, setStored] = useDailyGuesses("major", game);
  const [stats, setStats] = useDailyStats("major", game, day);
  // Whether this visit played it: the answer takes the focus only then, and an old day's rows don't shake again.
  const [acted, setActed] = useState(false);
  // Whether a guess was made on this visit: the grand finals video plays by itself only then.
  const [guessedNow, setGuessedNow] = useState(false);
  const bySlug = useMemo(() => new Map(options.map((o) => [o.slug, o])), [options]);
  const guesses = useMemo(() => savedGuesses(stored, day).filter((s) => bySlug.has(s)).slice(0, MAJOR_TRIES), [stored, day, bySlug]);
  const rows = guesses.map((s) => bySlug.get(s)!);
  const won = guesses.includes(answer.slug);
  // Given up (round 1192): the answer shows and the day counts as a miss, as running out of tries does.
  const gaveUp = !won && savedGaveUp(stored, day);
  const done = won || gaveUp || guesses.length >= MAJOR_TRIES;
  const giveUp = () => {
    setActed(true);
    setStored(JSON.stringify({ day, guesses, gaveUp: true }));
    setStats(addResult(stats, day, false));
    setGuessedNow(true);
  };
  const guess = (slug: string) => {
    const next = [...guesses, slug];
    setStored(JSON.stringify({ day, guesses: next }));
    if (slug === answer.slug || next.length >= MAJOR_TRIES) setStats(addResult(stats, day, slug === answer.slug));
    setActed(true);
    setGuessedNow(true);
  };
  const lastRow = useShowLast(guesses.length, acted && !done);
  const share = () => shareResult(`${t("history.arcade.major.title")} · ${gameLabel} #${day}\n${shareSquares(guesses.map((s) => s === answer.slug), MAJOR_TRIES)}\nhttps://smashy.gg/arcade/major?game=${game}`, t("ui.copied"), t("ui.shareFailed"));
  const last = rows.at(-1);
  const lastHint = last ? majorHint(last, answer) : null;
  return (
    <div className="flex flex-col gap-4">
      {finals && <FinalsFaceOff sides={finals.sides} fromSet={finals.fromSet} replay={finals.replay} />}
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.major.number", { n: day, game: gameLabel })}</p>
          <Pips results={guesses.map((s) => s === answer.slug)} total={MAJOR_TRIES} />
        </div>
        <h2 className="font-bold">{t("history.arcade.major.prompt")}</h2>
        <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {top8.map((name, i) => (
            <li key={`${i}-${name}`} className="arcade-flip flex gap-2" style={at(i * 0.5)}>
              <span className="w-5 shrink-0 text-right font-semibold tabular-nums text-muted">{PLACES[i] ?? i + 1}</span>
              <span className="min-w-0 truncate">{name}</span>
            </li>
          ))}
        </ol>
      </div>

      <p className="sr-only" role="status">{acted && !done && last && lastHint ? [`${t("history.arcade.sets.wrong")} ${last.name}`, `${last.year}: ${t(YEAR[lastHint.year])}`, lastHint.entrants && last.entrants !== null && `${t("history.arcade.entrants", { n: last.entrants })}: ${t(SIZE[lastHint.entrants])}`].filter(Boolean).join(". ") : ""}</p>
      {rows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rows.map((g, i) => {
            const hint = majorHint(g, answer);
            return (
              <li key={g.slug} ref={i === rows.length - 1 ? lastRow : undefined} className={`arcade-reveal card flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm ${hint.right ? "arcade-pop arcade-right" : acted && i === rows.length - 1 ? "arcade-shake" : ""}`}>
                <span className="font-semibold"><Icon name={hint.right ? "check" : "close"} className={hint.right ? "text-success" : "text-danger"} /> {g.name}</span>
                {!hint.right && (
                  <span className="flex flex-wrap gap-2 text-meta">
                    <span className={chip(hint.year === "same")} style={at(1)}>{g.year} · {t(YEAR[hint.year])} <Icon name={ARROW[hint.year]} /></span>
                    {hint.entrants && g.entrants !== null && (
                      <span className={chip(hint.entrants === "same")} style={at(2)}>{t("history.arcade.entrants", { n: g.entrants })} · {t(SIZE[hint.entrants])} <Icon name={ARROW[hint.entrants]} /></span>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {done ? (
        <div data-land className="arcade-pop arcade-reveal card relative flex flex-col gap-3 p-4">
          {won && <Confetti />}
          <Land as="p" on={acted} className="text-lg font-bold">{won ? t("history.arcade.major.won", { n: guesses.length }) : t(gaveUp ? "history.arcade.gaveUp" : "history.arcade.major.lost")}</Land>
          <p className="text-sm">
            {answer.name.includes(String(answer.year)) ? t("history.arcade.player.answer", { name: answer.name }) : t("history.arcade.major.answer", { name: answer.name, year: answer.year })}{" "}
            <Link href={answerHref} className="link font-semibold">{t("history.arcade.major.see")}</Link>
          </p>
          {video && <FinalsVideo video={video} play={guessedNow} />}
          {stats.streak > 0 && stats.last === day && <p className="text-sm font-semibold"><span className="arcade-bump"><Icon name="flame" filled /></span> {t("history.arcade.streak", { n: stats.streak })} <span className="font-normal text-muted">· {t("history.arcade.streakBest", { n: stats.best })}</span></p>}
          <div className="flex flex-wrap items-center gap-3">
            <OtherDaily here={`major:${game}`} day={day} />
            <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
            <Link href="/arcade" className="text-sm font-semibold text-brand">{t("history.arcade.more")}</Link>
          </div>
          <NextPuzzle />
          <ArcadeBoard game={`major:${game}`} day={day} total={MAJOR_TRIES} mine={puzzleScore(won, guesses.length, MAJOR_TRIES)} tries />
        </div>
      ) : (
        <GuessBox options={options} used={guesses} left={MAJOR_TRIES - guesses.length} showLeft placeholder={t("history.arcade.major.placeholder")} none={t("history.arcade.major.none")} maxLength={60} onGuess={guess} onGiveUp={giveUp} />
      )}
    </div>
  );
}
