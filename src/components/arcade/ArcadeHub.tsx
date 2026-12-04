"use client";
// The Arcade page (round 948, Matthew: "Overhaul of this page"). It was a grid of five text cards; now it reads
// like a game-select screen: a hero that knows today's progress (puzzles solved, streak, the clock to the next
// ones) with one button to the next thing to play, the two daily puzzles as big picture cards, and the
// play-anytime games in a row under them. Each card's picture is a few plain shapes drawn here (no artwork
// from the games), in the game's own colour. This browser's record fills in the chips.
// Round 995 (Matthew: "Try harder to overhaul the visuals and cards"): the hero is an arcade marquee (a gold logo,
// a scoreboard; its chasing lights came out in round 996), the sections have numbered plates, and the cards have cut corners, coloured frames and
// halftone pictures; the daily puzzles carry a "Daily #N" plate and a stamp for today. The look is in
// arcadeHub.css.
import Link from "next/link";
import { useState } from "react";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { NextPuzzle, Pips } from "@/components/arcade/ArcadeBits";
import { useDailyStats } from "@/components/arcade/useDaily";
import { DAILY_GAMES, SETS_PER_ROUND, liveStreak, type DailyStats } from "@/lib/arcade";
import { GAMES } from "@/lib/games";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { useStoredState } from "@/lib/useStoredState";
import { ART, GAME_LOOK, QUIZ_LOOK } from "./ArcadeArt";
import "./arcadeHub.css";

// Each game's one-line pitch (`line`) is no longer shown under its card's picture (Matthew, round 1171: "remove the
// text under the graphics"); the quizzes' start screens and the link previews still use it.
type Game = { href: string; title: MessageKey; line: MessageKey; color: string; art: React.ReactNode };
const MAJOR: Game = { href: "/arcade/major", title: "history.arcade.major.title", line: "history.arcade.major.line", color: "#ffd447", art: ART.major };
const PLAYER: Game = { href: "/arcade/player", title: "history.arcade.player.title", line: "history.arcade.player.line", color: "#ff6b5e", art: ART.player };
const HL: Game = { href: "/arcade/higher-lower", ...GAME_LOOK.hl };
const SETS: Game = { href: "/arcade/sets", ...GAME_LOOK.sets };
const DI: Game = { href: "/arcade/di", ...GAME_LOOK.di };
const PUNISH: Game = { href: "/arcade/punish", ...GAME_LOOK.punish };
const EXCHANGE: Game = { href: "/arcade/exchange", ...GAME_LOOK.exchange };
const NAME: Game = { href: "/arcade/name", ...GAME_LOOK.name };
const REACT: Game = { href: "/arcade/react", ...GAME_LOOK.react };
const STAGE: Game = { href: "/arcade/stage", ...GAME_LOOK.stage };
// Left to right (Matthew's order): Does it kill?, Guess the move, Which is faster?; then Which is safer on shield?
// (round 968) as a wide card across the next row (round 995), so the first three stay as he set them.
const QUIZZES: (Game & { best: string })[] = [
  { href: "/arcade/kill", ...QUIZ_LOOK.kill, best: "arcade.fq.kill.best" },
  { href: "/arcade/move", ...QUIZ_LOOK.move, best: "arcade.fq.move.best" },
  { href: "/arcade/frames", ...QUIZ_LOOK.frames, best: "arcade.fq.frames.best" },
  { href: "/arcade/shield", ...QUIZ_LOOK.shield, best: "arcade.fq.shield.best" },
];
const TECH: Game = { href: "/arcade/tech-chase", ...GAME_LOOK.tech };
// The replay player (round 1082, Matthew couldn't find it from the app: it had no link in any menu). Since round 1135
// Falco spiking Fox painted from the game's models (public/outlines/melee/cards/replay.webp, made by
// tools/melee-disc/build-replay-card.mjs), a play button over it; where that file isn't served (the open-source copy), a screen with a
// play button and a timeline, in the cards' plain shapes.
function ReplayArt({ fallback }: { fallback: React.ReactNode }) {
  const [missing, setMissing] = useState(false);
  if (missing) return <>{fallback}</>;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small local picture; the image optimizer would add a server call */}
      <img src="/outlines/melee/cards/replay.webp" alt="" loading="lazy" onError={() => setMissing(true)} className="ah-photo" />
      <svg viewBox="0 0 200 110" aria-hidden="true" className="ah-over">
        <circle cx={100} cy={55} r={22} fill="rgba(10,8,32,0.6)" stroke="#fff" strokeWidth={3} />
        <path d="M93 43v24l20-12z" fill="#fff" />
      </svg>
    </>
  );
}
const REPLAY: Game = {
  href: "/replays/watch",
  title: "play.watch.title",
  line: "play.watch.subtitle",
  color: "#ff7ab6",
  art: (
    <ReplayArt
      fallback={
    <svg viewBox="0 0 200 110" aria-hidden="true">
      <rect x={40} y={12} width={120} height={70} rx={6} fill="none" stroke="#ff7ab6" strokeWidth={5} />
      <path d="M90 32v30l26-15z" fill="#fff" />
      <rect x={40} y={92} width={120} height={5} rx={2} fill="#ff7ab6" opacity={0.45} />
      <rect x={40} y={92} width={52} height={5} rx={2} fill="#ff7ab6" />
      <circle cx={92} cy={94.5} r={6} fill="#fff" />
    </svg>
      }
    />
  ),
};

/** A quiz's card: its best score out of ten is read here, one stored value per card. */
function QuizCard({ quiz, i, wide }: { quiz: (typeof QUIZZES)[number]; i: number; wide?: boolean }) {
  const t = useT();
  const [best] = useStoredState(quiz.best, "0");
  return <GameCard game={quiz} i={i} wide={wide} chip={Number(best) > 0 ? <>★ {t("history.arcade.sets.best", { n: Number(best), total: 10 })}</> : <span className="text-muted">{t("history.arcade.tile.fresh")}</span>} />;
}

type Stamp = "won" | "missed" | "waiting";

function GameCard({ game, chip, i, big = false, wide = false, badge, stamp }: { game: Game; chip: React.ReactNode; i: number; big?: boolean; wide?: boolean; badge?: string; stamp?: Stamp }) {
  const t = useT();
  return (
    <li className={`ah-pop ${wide ? "ah-wide" : ""}`} style={{ animationDelay: `${i * 60}ms`, "--tile": game.color } as React.CSSProperties}>
      <Link href={game.href} className={`ah-card ${big ? "ah-big" : ""}`}>
        <span className="ah-inner">
          <span className="ah-art">
            {game.art}
            {badge && <span className="ah-badge">{badge}</span>}
            {stamp && (
              <span aria-hidden="true" className={`ah-stamp ah-${stamp}`}>
                {stamp === "won" ? "✓" : stamp === "missed" ? "✗" : ""}
              </span>
            )}
          </span>
          <span className="ah-body">
            <span className="ah-title">{t(game.title)}</span>
            <span className="ah-foot">
              <span>{chip}</span>
              <span className="ah-play">
                {t("history.arcade.play")} <span aria-hidden="true">→</span>
              </span>
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}

/** A section: a numbered gold plate, its title and a line, then its cards. */
function Section({ n, id, title, className, children }: { n: number; id: string; title: MessageKey; className: string; children: React.ReactNode }) {
  const t = useT();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="ah-head">
        <span aria-hidden="true" className="ah-num">{String(n).padStart(2, "0")}</span>
        {t(title)}
      </h2>
      <ul className={className}>{children}</ul>
    </section>
  );
}

export default function ArcadeHub({ day }: { day: number }) {
  const t = useT();
  // Each daily puzzle has one for each daily game (round 1028): Melee and Ultimate.
  const [playerA] = useDailyStats("player", DAILY_GAMES[0], day);
  const [playerB] = useDailyStats("player", DAILY_GAMES[1], day);
  const [majorA] = useDailyStats("major", DAILY_GAMES[0], day);
  const [majorB] = useDailyStats("major", DAILY_GAMES[1], day);
  const [hlBest] = useStoredState("arcade.hl.best", "0");
  const [setsBest] = useStoredState("arcade.sets.best", "0");
  const [techBest] = useStoredState("arcade.tech.best", "0");
  const [diBest] = useStoredState("arcade.di.best", "0");
  const [punishBest] = useStoredState("arcade.punish.best", "0");
  const [exchangeBest] = useStoredState("arcade.exchange.best", "0");
  const [nameBest] = useStoredState("arcade.name.best", "0");
  const [reactBest] = useStoredState("arcade.react.best", "0");
  const [stageBest] = useStoredState("arcade.stage.best", "0");
  // Guess the player first, on the left (Matthew); the hero's button also goes to the first unsolved one in this order.
  const withGames = (game: Game, a: DailyStats, b: DailyStats) => ({ game, games: [{ key: DAILY_GAMES[0], stats: a }, { key: DAILY_GAMES[1], stats: b }] });
  const daily = [withGames(PLAYER, playerA, playerB), withGames(MAJOR, majorA, majorB)];
  const all = daily.flatMap((d) => d.games.map((g) => ({ href: `${d.game.href}?game=${g.key}`, stats: g.stats })));
  const done = all.filter((d) => d.stats.last === day);
  const streak = Math.max(...all.map((d) => liveStreak(d.stats, day)));
  const nextHref = all.find((d) => d.stats.last !== day)?.href ?? HL.href;
  // A card goes to its first game not played today; its stamp is a ✓ once every game is solved, a ✗ once all are played.
  const cardOf = (d: (typeof daily)[number]) => {
    const open = d.games.find((g) => g.stats.last !== day);
    const stamp: Stamp = open ? "waiting" : d.games.every((g) => g.stats.won) ? "won" : "missed";
    return { game: { ...d.game, href: `${d.game.href}?game=${(open ?? d.games[0]).key}` }, stamp };
  };
  const dailyChip = (d: (typeof daily)[number]) => (
    <span className="flex flex-wrap gap-x-2">
      {d.games.map(({ key, stats }) => (
        <span key={key} className={stats.last !== day ? "" : stats.won ? "text-success" : "text-muted"} style={stats.last !== day ? { color: "var(--tile)" } : undefined}>
          {GAMES[key].short} {stats.last !== day ? "●" : stats.won ? "✓" : "✗"}
        </span>
      ))}
    </span>
  );
  const bestChip = (n: number, text: string) => (n > 0 ? <>★ {text}</> : <span className="text-muted">{t("history.arcade.tile.fresh")}</span>);

  return (
    <div className="flex flex-col gap-7">
      <header className="ah-hero">
        <span aria-hidden="true" className="ah-floaters">
          <span />
          <span />
          <span />
          <span />
          <span />
        </span>
        <div className="ah-hero-main">
          <p className="ah-eyebrow">{t("history.arcade.card.tag")}</p>
          <p className="ah-logo">{t("history.arcade.title")}</p>
          <Link href={nextHref} className="ah-start">
            <span aria-hidden="true" className="ah-blink">▶</span>
            {t(done.length < all.length ? "history.arcade.hero.cta" : "history.arcade.hero.keep")}
          </Link>
        </div>
        <dl className="ah-board">
          <div>
            <dt>{t("history.arcade.hero.today")}</dt>
            <dd>
              <span>{done.length}/{all.length}</span>
              <Pips results={done.map((d) => d.stats.won)} total={all.length} />
            </dd>
          </div>
          <div>
            <dt>{t("history.arcade.hero.streak")}</dt>
            <dd>{streak > 0 ? `🔥 ${streak}` : "0"}</dd>
          </div>
          <div>
            <dt>{t("history.arcade.hero.next")}</dt>
            <dd>
              <NextPuzzle bare className="" />
            </dd>
          </div>
        </dl>
      </header>
      {/* Round 1165: the look of every game's pictures, set here too. */}
      <DetailSwitch />

      <Section n={1} id="arcade-daily" title="history.arcade.sec.daily" className="grid gap-3 sm:grid-cols-2">
        {daily.map((d, i) => {
          const card = cardOf(d);
          return <GameCard key={d.game.href} game={card.game} big i={i} badge={`${t("history.arcade.daily")} #${day}`} stamp={card.stamp} chip={dailyChip(d)} />;
        })}
      </Section>

      <Section n={2} id="arcade-anytime" title="history.arcade.sec.anytime" className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <GameCard game={SETS} i={2} chip={bestChip(Number(setsBest), t("history.arcade.sets.best", { n: Number(setsBest), total: SETS_PER_ROUND }))} />
        <GameCard game={HL} i={3} chip={bestChip(Number(hlBest), t("history.arcade.hl.best", { n: Number(hlBest) }))} />
      </Section>

      <Section n={3} id="arcade-knowledge" title="history.arcade.sec.knowledge" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {QUIZZES.map((quiz, i) => (
          <QuizCard key={quiz.href} quiz={quiz} i={4 + i} wide={i === QUIZZES.length - 1} />
        ))}
      </Section>

      <Section n={4} id="arcade-trainers" title="history.arcade.sec.trainers" className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <GameCard game={DI} i={8} chip={bestChip(Number(diBest), t("history.arcade.hl.best", { n: Number(diBest) }))} />
        <GameCard game={TECH} i={9} chip={bestChip(Number(techBest), t("history.arcade.hl.best", { n: Number(techBest) }))} />
        <GameCard game={PUNISH} i={10} chip={bestChip(Number(punishBest), t("history.arcade.sets.best", { n: Number(punishBest), total: 10 }))} />
        <GameCard game={EXCHANGE} i={11} chip={bestChip(Number(exchangeBest), t("history.arcade.sets.best", { n: Number(exchangeBest), total: 10 }))} />
        <GameCard game={NAME} i={12} chip={bestChip(Number(nameBest), t("history.arcade.sets.best", { n: Number(nameBest), total: 10 }))} />
        <GameCard game={REACT} i={13} chip={bestChip(Number(reactBest), t("history.arcade.sets.best", { n: Number(reactBest), total: 10 }))} />
        <GameCard game={STAGE} i={14} wide chip={bestChip(Number(stageBest), t("history.arcade.sets.best", { n: Number(stageBest), total: 10 }))} />
        <GameCard game={REPLAY} i={15} wide chip={null} />
      </Section>
    </div>
  );
}
