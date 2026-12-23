"use client";
// Guess the player (the Arcade's second daily puzzle): a mystery player from one game's major results, six
// tries. Each guess shows that player's own numbers with an arrow towards the answer's. The guesses and the
// streak of solved days are kept in this browser only. Moves like Guess the major (round 945).
// Round 1178: after the answer, the player's main character and a grand finals they played, on YouTube.
// Round 1553 (Matthew: "when you're on your first guess, there is no hint so the game seems unintuitive with too much
// unnecessary text and no visual"): a mystery card from the start, with the player's main as a silhouette (in color
// after REVEAL_AFTER misses, or once a guess shares it) and a tile for each number that fills in as guesses narrow
// it ("≥ 3", "2010–2015"); each guess is a row of the same tiles. The how-to lines sit behind a "?".
import Icon, { type IconName } from "@/components/ui/Icon";
import Link from "next/link";
import { useMemo, useState } from "react";
import ArcadeBoard from "@/components/arcade/ArcadeBoard";
import { puzzleScore } from "@/lib/arcadeScores";
import GuessBox from "@/components/arcade/GuessBox";
import { Land, shareResult, useShowLast } from "@/components/arcade/play";
import { Confetti, NextPuzzle, Pips } from "@/components/arcade/ArcadeBits";
import { PLAYER_TRIES, addResult, knownText, shortCountry, playerHint, playerKnown, savedGaveUp, savedGuesses, shareSquares, type Compare, type PlayerOption } from "@/lib/arcade";
import { useT } from "@/lib/i18n/client";
import Hint from "@/components/ui/Hint";
import { gameFile, hasGameFile } from "@/lib/gameFiles";
import type { GameKey } from "@/lib/games";
import FinalsVideo from "@/components/arcade/FinalsVideo";
import OtherDaily from "@/components/arcade/OtherDaily";
import type { FinalsVideo as Video } from "@/lib/finalsVideo";
import { useDailyGuesses, useDailyStats } from "@/components/arcade/useDaily";

const ARROW: Record<Compare, IconName> = { higher: "arrowUp", lower: "arrowDown", same: "check" };
const at = (i: number) => ({ "--i": i }) as React.CSSProperties;
const range = (k: Parameters<typeof knownText>[0]) => knownText(k).replace("–", "–\u200b");
// The main standing, painted from the game and looping its idle (tools/ultimate-files/build-poses.py, an animated
// picture since round 1555); its stock icon where there's no pose.
const posePath = (main: string | null) => (main ? `ultimate/poses/${main}.webp` : null);
const REVEAL_AFTER = 3; // misses before the main shows in color
const COLS = "grid grid-cols-[4rem_repeat(5,minmax(0,1fr))] items-center gap-1.5";
// One square of the board: a column's value, green when it's the answer's, amber when close (the same country).
function Tile({ children, state = "none", i = 0, label, spoken = false }: { /** Reads its label out before its value. */ spoken?: boolean; children: React.ReactNode; state?: "right" | "near" | "none" | "open"; i?: number; label?: string }) {
  const look = state === "right" ? "border-success bg-success/15 text-success" : state === "near" ? "border-warning bg-warning/15 text-warning" : state === "open" ? "border-dashed border-line text-muted" : "border-line bg-surface";
  return (
    <span title={label} className={`arcade-flip flex min-h-12 min-w-0 flex-col items-center justify-center rounded border px-0.5 text-center text-sm font-bold leading-tight tabular-nums ${look}`} style={at(i)}>
      {spoken && <span className="sr-only">{label}: </span>}
      {children}
    </span>
  );
}

export default function GuessPlayer({ day, game, gameLabel, answer, answerHref, options, video }: { video: { video: Video; major: string } | null; day: number; game: GameKey; gameLabel: string; answer: PlayerOption; answerHref: string; options: PlayerOption[] }) {
  const t = useT();
  const [stored, setStored] = useDailyGuesses("player", game);
  const [stats, setStats] = useDailyStats("player", game, day);
  // Whether this visit played it: the answer takes the focus only then, and an old day's rows don't shake again.
  const [acted, setActed] = useState(false);
  // Whether a guess was made on this visit: the video plays by itself only then.
  const [guessedNow, setGuessedNow] = useState(false);
  const bySlug = useMemo(() => new Map(options.map((o) => [o.slug, o])), [options]);
  const guesses = useMemo(() => savedGuesses(stored, day).filter((s) => bySlug.has(s)).slice(0, PLAYER_TRIES), [stored, day, bySlug]);
  const won = guesses.includes(answer.slug);
  // Given up (round 1192): the answer shows and the day counts as a miss, as running out of tries does.
  const gaveUp = !won && savedGaveUp(stored, day);
  const done = won || gaveUp || guesses.length >= PLAYER_TRIES;
  const giveUp = () => {
    setActed(true);
    setStored(JSON.stringify({ day, guesses, gaveUp: true }));
    setStats(addResult(stats, day, false));
  };
  const known = playerKnown(guesses.filter((g) => g !== answer.slug).map((g) => bySlug.get(g)!), answer);
  const misses = guesses.filter((g) => g !== answer.slug).length;
  const showMain = done || known.main || misses >= REVEAL_AFTER;
  const pose = posePath(answer.main) && hasGameFile(posePath(answer.main)!) ? posePath(answer.main) : null;
  const guess = (slug: string) => {
    const next = [...guesses, slug];
    setStored(JSON.stringify({ day, guesses: next }));
    if (slug === answer.slug || next.length >= PLAYER_TRIES) setStats(addResult(stats, day, slug === answer.slug));
    setActed(true);
    setGuessedNow(true);
  };
  const lastRow = useShowLast(guesses.length, acted && !done);
  const share = () => shareResult(`${t("history.arcade.player.title")} · ${gameLabel} #${day}\n${shareSquares(guesses.map((s) => s === answer.slug), PLAYER_TRIES)}\nhttps://smashy.gg/arcade/player?game=${game}`, t("ui.copied"), t("ui.shareFailed"));
  // A guess's tiles in words, for screen readers.
  const guessLine = (g: PlayerOption) => {
    const hint = playerHint(g, answer);
    const region = { place: "✓", country: "≈", other: "✗" }[hint.region as string] ?? "";
    return [
      g.mainName && `${t("history.arcade.player.main", { name: g.mainName })} ${hint.main ? "✓" : "✗"}`,
      `${t("history.arcade.player.wins", { n: g.wins })} ${ARROW[hint.wins]}`,
      `${t("history.arcade.player.top8s", { n: g.top8s })} ${ARROW[hint.top8s]}`,
      `${t("history.arcade.player.first", { n: g.firstYear })} ${ARROW[hint.firstYear]}`,
      `${t("history.arcade.player.last", { n: g.lastYear })} ${ARROW[hint.lastYear]}`,
      g.country && `${t("history.arcade.player.from", { where: g.country })} ${region}`,
    ].filter(Boolean).join(", ");
  };
  const last = guesses.length ? bySlug.get(guesses[guesses.length - 1]) : undefined;
  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.major.number", { n: day, game: gameLabel })}</p>
          <Pips results={guesses.map((s) => s === answer.slug)} total={PLAYER_TRIES} />
        </div>
        <div className="flex items-center gap-2">
          <h2 className="font-bold">{t("history.arcade.player.prompt", { game: gameLabel })}</h2>
          <Hint>
            <span className="flex flex-col gap-1">
              <span>{t("history.arcade.player.blurb")}</span>
              <span>{t("history.arcade.player.reveal", { n: REVEAL_AFTER })}</span>
              <span>{t("history.arcade.player.legend")}</span>
              <span>{t("history.arcade.player.regionLegend")}</span>
            </span>
          </Hint>
        </div>
        {/* The mystery player: what's known so far, one tile a column. */}
        <div className={`${COLS} mt-1 text-[0.65rem] font-semibold uppercase tracking-wide text-muted`} aria-hidden="true">
          {(["main", "wins", "top8s", "first", "last", "from"] as const).map((c) => <span key={c} className="truncate text-center">{t(`history.arcade.player.col.${c}`)}</span>)}
        </div>
        <div className={COLS}>
          <span className={`arcade-mystery relative flex h-[4.75rem] w-16 items-center justify-center overflow-hidden rounded border ${showMain ? "border-success bg-success/15" : "border-line bg-surface"}`} title={showMain ? (answer.mainName ?? undefined) : t("history.arcade.player.clue")}>
            {pose ? (
              // eslint-disable-next-line @next/next/no-img-element -- a small painted pose, in shadow until it's revealed
              <img src={gameFile(pose)} alt={showMain ? (answer.mainName ?? "") : t("history.arcade.player.clue")} className="h-[4.25rem] w-14 object-contain transition-[filter] duration-700" style={showMain ? undefined : { filter: "brightness(0) invert(1) drop-shadow(0 0 5px rgb(255 205 80 / 0.85))" }} />
            ) : showMain && answer.mainIcon ? (
              // eslint-disable-next-line @next/next/no-img-element -- a stock icon
              <img src={answer.mainIcon} alt={answer.mainName ?? ""} width={48} height={48} className="h-12 w-12 object-contain" />
            ) : (
              <span className="text-2xl font-bold text-muted">?</span>
            )}
          </span>
          <Tile state={known.wins.exact ? "right" : known.wins.lo !== null || known.wins.hi !== null ? "none" : "open"} spoken label={t("history.arcade.player.col.wins")}>{done ? answer.wins : range(known.wins)}</Tile>
          <Tile state={known.top8s.exact ? "right" : known.top8s.lo !== null || known.top8s.hi !== null ? "none" : "open"} spoken label={t("history.arcade.player.col.top8s")}>{done ? answer.top8s : range(known.top8s)}</Tile>
          <Tile state={known.firstYear.exact ? "right" : known.firstYear.lo !== null || known.firstYear.hi !== null ? "none" : "open"} spoken label={t("history.arcade.player.col.first")}>{done ? answer.firstYear : range(known.firstYear)}</Tile>
          <Tile state={known.lastYear.exact ? "right" : known.lastYear.lo !== null || known.lastYear.hi !== null ? "none" : "open"} spoken label={t("history.arcade.player.col.last")}>{done ? answer.lastYear : range(known.lastYear)}</Tile>
          <Tile state={known.from ? "near" : "open"} label={known.from ?? t("history.arcade.player.col.from")}><span className="w-full truncate text-xs">{done ? (answer.country ? shortCountry(answer.country) : "?") : known.from ? shortCountry(known.from.split(" · ")[0]) : "?"}</span></Tile>
        </div>
        {!done && (showMain ? <p className="text-meta font-semibold text-success">{answer.mainName}</p> : pose && <p className="text-meta text-muted">{t("history.arcade.player.clue")}</p>)}
      </div>

      <p className="sr-only" role="status">{acted && !done && last ? `${t("history.arcade.sets.wrong")} ${last.name}: ${guessLine(last)}` : ""}</p>
      {guesses.length > 0 && (
        <ul className="flex flex-col gap-2">
          {guesses.map((slug, i) => {
            const g = bySlug.get(slug)!;
            const hint = playerHint(g, answer);
            const num = (c: Compare) => (c === "same" ? "right" : "none");
            return (
              <li key={g.slug} ref={i === guesses.length - 1 ? lastRow : undefined} className={`arcade-reveal card flex flex-col gap-1.5 p-2.5 ${hint.right ? "arcade-pop arcade-right" : acted && i === guesses.length - 1 ? "arcade-shake" : ""}`}>
                <span className="text-sm font-semibold"><Icon name={hint.right ? "check" : "close"} className={hint.right ? "text-success" : "text-danger"} /> {g.name}</span>
                <span className="sr-only">{guessLine(g)}</span>
                <span className={COLS} aria-hidden="true">
                  <span className={`arcade-flip relative mx-auto flex h-12 w-12 items-center justify-center rounded border ${hint.main ? "border-success bg-success/15" : "border-line bg-surface"}`} style={at(0)} title={g.mainName ?? undefined}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a stock icon */}
                    {g.mainIcon ? <img src={g.mainIcon} alt={g.mainName ?? ""} width={32} height={32} className="h-8 w-8 object-contain" /> : <span className="text-muted">?</span>}
                    {/* round 1625: marked as well as colored */}
                    <span className={`absolute bottom-0 right-0.5 text-xs font-bold leading-none ${hint.main ? "text-success" : "text-muted"}`}>{g.mainIcon && <Icon name={hint.main ? "check" : "close"} />}</span>
                  </span>
                  <Tile state={num(hint.wins)} i={1} label={t("history.arcade.player.wins", { n: g.wins })}>{g.wins}<span className="text-xs"><Icon name={ARROW[hint.wins]} /></span></Tile>
                  <Tile state={num(hint.top8s)} i={2} label={t("history.arcade.player.top8s", { n: g.top8s })}>{g.top8s}<span className="text-xs"><Icon name={ARROW[hint.top8s]} /></span></Tile>
                  <Tile state={num(hint.firstYear)} i={3} label={t("history.arcade.player.first", { n: g.firstYear })}>{g.firstYear}<span className="text-xs"><Icon name={ARROW[hint.firstYear]} /></span></Tile>
                  <Tile state={num(hint.lastYear)} i={4} label={t("history.arcade.player.last", { n: g.lastYear })}>{g.lastYear}<span className="text-xs"><Icon name={ARROW[hint.lastYear]} /></span></Tile>
                  <Tile state={hint.region === "place" ? "right" : hint.region === "country" ? "near" : "none"} i={5} label={g.country ? t("history.arcade.player.from", { where: g.place ? `${g.country} · ${g.place}` : g.country }) : undefined}>
                    <span className="w-full truncate text-xs">{g.country ? shortCountry(g.country) : "?"}</span>
                    <span className="text-xs">{hint.region === "place" ? <Icon name="check" /> : hint.region === "country" ? "≈" : hint.region === "other" ? <Icon name="close" /> : ""}</span>
                  </Tile>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {done ? (
        <div data-land className="arcade-pop arcade-reveal card relative flex flex-col gap-3 p-4">
          {won && <Confetti />}
          <Land as="p" on={acted} className="text-lg font-bold">{won ? t("history.arcade.major.won", { n: guesses.length }) : t(gaveUp ? "history.arcade.gaveUp" : "history.arcade.major.lost")}</Land>
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- a stock icon */}
            {answer.mainIcon && <img src={answer.mainIcon} alt={answer.mainName ?? ""} width={48} height={48} className="h-12 w-12 shrink-0 object-contain" />}
            <p className="text-sm">
              {t("history.arcade.player.answer", { name: answer.name })}{" "}
              <Link href={answerHref} className="link font-semibold">{t("history.arcade.player.see")}</Link>
            </p>
          </div>
          {video && <FinalsVideo video={video.video} play={guessedNow} title={t("history.arcade.player.videoTitle")} note={t("history.arcade.player.videoNote", { major: video.major })} />}
          {stats.streak > 0 && stats.last === day && <p className="text-sm font-semibold"><span className="arcade-bump"><Icon name="flame" filled /></span> {t("history.arcade.streak", { n: stats.streak })} <span className="font-normal text-muted">· {t("history.arcade.streakBest", { n: stats.best })}</span></p>}
          <div className="flex flex-wrap items-center gap-3">
            <OtherDaily here={`player:${game}`} day={day} />
            <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
            <Link href="/arcade" className="text-sm font-semibold text-brand">{t("history.arcade.more")}</Link>
          </div>
          <NextPuzzle />
          <ArcadeBoard game={`player:${game}`} day={day} total={PLAYER_TRIES} mine={puzzleScore(won, guesses.length, PLAYER_TRIES)} tries />
        </div>
      ) : (
        <GuessBox options={options} used={guesses} left={PLAYER_TRIES - guesses.length} placeholder={t("history.arcade.player.placeholder")} none={t("history.arcade.player.none")} maxLength={40} onGuess={guess} onGiveUp={giveUp} />
      )}
    </div>
  );
}
