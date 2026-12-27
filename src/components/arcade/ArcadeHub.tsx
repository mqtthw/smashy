"use client";
// The Arcade page (round 948, Matthew: "Overhaul of this page"). It was a grid of five text cards; now it reads
// like a game-select screen: a hero that knows today's progress (puzzles solved, streak, the clock to the next
// ones) with one button to the next thing to play, the two daily puzzles as big picture cards, and the
// play-anytime games in a row under them. Each card's picture is a few plain shapes drawn here (no artwork
// from the games), in the game's own colour. This browser's record fills in the chips.
// Visual overhaul (docs/visual-overhaul.md): the hero is a marquee of the games' own pictures with the day's scoreboard
// under it, and each card its picture and one flat colour. The look is in arcadeHub.css.
// Round 1179 (Matthew: the daily games were "too dry" to be on top): the Guess the major card shows today's grand
// finalists, their characters' icons facing each other, for the game the card opens.
import Icon from "@/components/ui/Icon";
import { LAST } from "@/components/arcade/GameStage";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import GamePhoto from "@/components/arcade/GamePhoto";
import { NextPuzzle, Pips } from "@/components/arcade/ArcadeBits";
import { glide, useFreshDay } from "@/components/arcade/play";
import { useDailyStats } from "@/components/arcade/useDaily";
import { DAILY_GAMES, GAUNTLET, SETS_PER_ROUND, liveStreak, readStats, savedRun, type DailyStats } from "@/lib/arcade";
import { GAMES } from "@/lib/games";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { useStoredMax, useStoredState } from "@/lib/useStoredState";
import { GAME_LOOK, GAUNTLET_LOOK, MAJOR_LOOK, PLAYER_LOOK, QUIZ_LOOK } from "./ArcadeArt";
import "./arcadeHub.css";

// Each game's one-line pitch (`line`) is no longer shown under its card's picture (Matthew, round 1171: "remove the
// text under the graphics"); the quizzes' start screens and the link previews still use it.
type Game = { href: string; title: MessageKey; line: MessageKey; color: string; flat?: string; art: React.ReactNode };
const MAJOR: Game = { href: "/arcade/major", ...MAJOR_LOOK };
const PLAYER: Game = { href: "/arcade/player", ...PLAYER_LOOK };
const HL: Game = { href: "/arcade/higher-lower", ...GAME_LOOK.hl };
const SETS: Game = { href: "/arcade/sets", ...GAME_LOOK.sets };
const DI: Game = { href: "/arcade/di?game=melee", ...GAME_LOOK.di };
// Round 1539: DI survival on the Ultimate shelf too, opening Ultimate's game.
const ULT_DI: Game = { href: "/arcade/di?game=ultimate", ...GAME_LOOK.ultdi };
const PUNISH: Game = { href: "/arcade/punish", ...GAME_LOOK.punish };
const EXCHANGE: Game = { href: "/arcade/exchange", ...GAME_LOOK.exchange };
const NAME: Game = { href: "/arcade/name", ...GAME_LOOK.name };
const REACT: Game = { href: "/arcade/react", ...GAME_LOOK.react };
const LCANCEL: Game = { href: "/arcade/l-cancel", ...GAME_LOOK.lcancel };
const SHORTHOP: Game = { href: "/arcade/short-hop", ...GAME_LOOK.shorthop };
const POWERSHIELD: Game = { href: "/arcade/powershield", ...GAME_LOOK.powershield };
const WOBBLE: Game = { href: "/arcade/wobble", ...GAME_LOOK.wobble };
const PARRY: Game = { href: "/arcade/parry", ...GAME_LOOK.parry };
const UTECH: Game = { href: "/arcade/tech", ...GAME_LOOK.utech };
const TECHREAD: Game = { href: "/arcade/tech-read", ...GAME_LOOK.techread };
const LEDGE: Game = { href: "/arcade/ledge", ...GAME_LOOK.ledge };
const GETUP: Game = { href: "/arcade/getup", ...GAME_LOOK.getup };
const DODGE: Game = { href: "/arcade/dodge", ...GAME_LOOK.dodge };
const GAUNTLET_GAME: Game = { href: "/arcade/gauntlet", ...GAUNTLET_LOOK };
const STAGE: Game = { href: "/arcade/stage", ...GAME_LOOK.stage };
// Left to right (Matthew's order): Does it kill?, Guess the move, Which is faster?; then Which is safer on shield?
// (round 968) as a wide card across the next row (round 995), so the first three stay as he set them.
// Round 1346: a quiz keeps one best per mode (FrameQuiz: Ultimate ".ult", Project+ ".pp", hard ".hard", hitboxes only
// ".hits"); the card shows the highest (before, only plain Melee's, so a best in any other mode never showed its star).
const QUIZ_MODES = ["", ".ult", ".pp"].flatMap((g) => ["", ".hard"].flatMap((h) => ["", ".hits"].map((x) => g + h + x)));
const QUIZZES: (Game & { best: string })[] = [
  { href: "/arcade/kill", ...QUIZ_LOOK.kill, best: "arcade.fq.kill" },
  { href: "/arcade/move", ...QUIZ_LOOK.move, best: "arcade.fq.move" },
  { href: "/arcade/frames", ...QUIZ_LOOK.frames, best: "arcade.fq.frames" },
  { href: "/arcade/shield", ...QUIZ_LOOK.shield, best: "arcade.fq.shield" },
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
      <img src="/outlines/melee/cards/replay.webp?v=2" alt="" loading="lazy" onError={() => setMissing(true)} className="ah-photo" />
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
function QuizCard({ quiz, i }: { quiz: (typeof QUIZZES)[number]; i: number }) {
  const t = useT();
  const best = useStoredMax(QUIZ_MODES.map((m) => `${quiz.best}${m}.best`));
  return <GameCard game={quiz} i={i} chip={best > 0 ? <><Icon name="star" filled /> {t("history.arcade.sets.best", { n: best, total: 10 })}</> : null} />;
}

// round 1364: how much game knowledge a game asks for, as one to three bars on its card (1 anyone, 2 some, 3 a lot).
const LEVEL: Record<string, 1 | 2 | 3> = {
  "/arcade/sets": 1, "/arcade/higher-lower": 1, "/arcade/stage": 1,
  "/arcade/major": 2, "/arcade/player": 2, "/arcade/gauntlet": 2, "/arcade/kill": 2, "/arcade/frames": 2, "/arcade/di": 2, "/arcade/exchange": 2, "/arcade/react": 2, "/arcade/l-cancel": 2, "/arcade/short-hop": 3, "/arcade/powershield": 3, "/arcade/wobble": 2, "/arcade/parry": 3, "/arcade/tech": 2, "/arcade/tech-read": 2, "/arcade/ledge": 2, "/arcade/getup": 2, "/arcade/dodge": 1,
  "/arcade/move": 3, "/arcade/shield": 3, "/arcade/tech-chase": 3, "/arcade/punish": 3, "/arcade/name": 3,
};
const LEVEL_NAME: MessageKey[] = ["history.arcade.level.1", "history.arcade.level.2", "history.arcade.level.3"];

type Stamp = "won" | "missed" | "waiting";
/** A daily game's two grand finalists: tag and character icon. */
export type CardFinals = { name: string; icon: string | null }[];

function FinalsArt({ sides }: { sides: CardFinals }) {
  return (
    <span className="ah-finals">
      {sides.map((s, i) => (
        <span key={i} className="ah-finalist">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small stock icon */}
          {s.icon && <img src={s.icon} alt="" width={64} height={64} loading="lazy" />}
          <span>{s.name}</span>
        </span>
      ))}
      <span aria-hidden="true" className="ah-vs">VS</span>
    </span>
  );
}

function GameCard({ game, chip, i, badge, stamp }: { game: Game; chip: React.ReactNode; i: number; badge?: string; stamp?: Stamp }) {
  const t = useT();
  const level = LEVEL[game.href.split("?")[0]];
  return (
    <li className="ah-pop" style={{ animationDelay: `${i * 60}ms`, "--tile": game.flat ?? game.color } as React.CSSProperties}>
      <Link href={game.href} className="ah-card">
        <span className="ah-art">
          {game.art}
          {badge && <span className="ah-badge">{badge}</span>}
          {(stamp === "won" || stamp === "missed") && (
            <span aria-hidden="true" className={`ah-stamp ah-${stamp}`}>
              <Icon name={stamp === "won" ? "check" : "close"} />
            </span>
          )}
        </span>
        <span className="ah-body">
          <span className="ah-title">{t(game.title)}</span>
          <span className="ah-meta">
            {level && (
              <span className="ah-level" role="img" aria-label={t(LEVEL_NAME[level - 1])} title={t(LEVEL_NAME[level - 1])}>
                {[1, 2, 3].map((n) => <span key={n} data-on={n <= level || undefined} />)}
              </span>
            )}
            {chip}
          </span>
          <span className="ah-play">
            <span className="sr-only">{t("history.arcade.play")}</span>
            <Icon name="triangleRight" />
          </span>
        </span>
      </Link>
    </li>
  );
}

// Round 1539 (Matthew: "the games are listed unorganized and are tedious to scroll through"): the games sit on
// shelves, one row each that swipes sideways (arrows on a computer), as a console's game library does, under a bar
// that jumps to each one. Before, four grids two cards wide made the phone page more than five screens tall.
type ShelfId = "arcade-daily" | "arcade-trivia" | "arcade-frames" | "arcade-melee" | "arcade-ult";
const JUMPS: { id: ShelfId; label: MessageKey | string }[] = [
  { id: "arcade-daily", label: "history.arcade.jump.daily" },
  { id: "arcade-trivia", label: "history.arcade.jump.trivia" },
  { id: "arcade-frames", label: "history.arcade.sec.frames" },
  { id: "arcade-melee", label: "Melee" },
  { id: "arcade-ult", label: "Ultimate" },
];

/** The bar of shelf names, kept at the top of the screen; the shelf in view is lit. */
function JumpBar() {
  const t = useT();
  const [on, setOn] = useState<ShelfId>("arcade-daily");
  // The lit shelf: the last one whose top has passed a third of the way down the screen (the first one up top).
  useEffect(() => {
    let frame = 0;
    const pick = () => {
      frame = 0;
      let lit: ShelfId = JUMPS[0].id;
      for (const j of JUMPS) {
        const el = document.getElementById(j.id);
        if (el && el.getBoundingClientRect().top < innerHeight / 3) lit = j.id;
      }
      setOn(lit);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(pick);
    };
    pick();
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  // The lit name slides into view along the bar (on a phone the last ones start off its right edge).
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const chip = bar.current?.querySelector<HTMLElement>("[aria-current]");
    if (bar.current && chip) bar.current.scrollTo({ left: chip.offsetLeft - 16, behavior: glide() });
  }, [on]);
  return (
    <nav ref={bar} aria-label={t("history.arcade.jump")} className="ah-jump">
      {JUMPS.map((j) => (
        <a key={j.id} href={`#${j.id}`} onClick={() => setOn(j.id)} aria-current={on === j.id ? "true" : undefined} className={`plate text-body ${on === j.id ? "plate-on" : ""}`}>
          <span>{j.label.startsWith("history.") ? t(j.label as MessageKey) : j.label}</span>
        </a>
      ))}
    </nav>
  );
}

/** A shelf: its title and how many games, arrows on a computer, then one row of cards that swipes sideways. */
function Shelf({ id, title, count, big = false, children }: { id: ShelfId; title: MessageKey; count: number; big?: boolean; children: React.ReactNode }) {
  const t = useT();
  const row = useRef<HTMLUListElement>(null);
  const go = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.85, behavior: glide() });
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="ah-shelf">
      <div className="ah-shelf-head">
        <h2 id={`${id}-h`} className="ah-head">
          {t(title)}
          <span aria-hidden="true" className="ah-num">{count}</span>
        </h2>
        <span className="ah-arrows">
          <button type="button" onClick={() => go(-1)} aria-label={t("history.arcade.shelf.prev")}><Icon name="chevronLeft" /></button>
          <button type="button" onClick={() => go(1)} aria-label={t("history.arcade.shelf.next")}><Icon name="chevronRight" /></button>
        </span>
      </div>
      <ul ref={row} className={`ah-row ${big ? "ah-row-big" : ""}`}>{children}</ul>
    </section>
  );
}

export default function ArcadeHub({ day, finals = {} }: { day: number; finals?: Partial<Record<string, CardFinals>> }) {
  const t = useT();
  useFreshDay(day);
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
  const [lcancelBest] = useStoredState("arcade.lcancel.best", "0");
  const [shorthopBest] = useStoredState("arcade.shorthop.best", "0");
  const [psLaserBest] = useStoredState("arcade.ps.laser.best", "0");
  const [psFoxBest] = useStoredState("arcade.ps.fox.best", "0");
  const [psSwingBest] = useStoredState("arcade.ps.swing.best", "0");
  const psBest = Math.max(Number(psLaserBest), Number(psFoxBest), Number(psSwingBest));
  const [wobbleBest] = useStoredState("arcade.wobble.best", "0");
  const [parryBest] = useStoredState("arcade.parry.best", "0");
  const [utechBest] = useStoredState("arcade.utech.best", "0");
  const [techreadBest] = useStoredState("arcade.techread.best", "0");
  const [ledgeBest] = useStoredState("arcade.ledge.best", "0");
  const [getupBest] = useStoredState("arcade.getup.best", "0");
  const [dodgeBest] = useStoredState("arcade.dodge.best", "0");
  // The last game played (round 1535, set by GameStage when Play is pressed): one tap back into it.
  const [lastStored] = useStoredState(LAST, "");
  const last = readLast(lastStored);
  // The daily gauntlet (round 1362): today's score on its card once it has been played.
  const [gauntletStored] = useStoredState("arcade.gauntlet", "");
  const gauntletRun = savedRun(gauntletStored, day);
  const gauntletDone = gauntletRun.length >= GAUNTLET.length;
  // round 1366: it counts in the hero too (solved today, the streak, the button to the next one).
  const [gauntletStatsStored] = useStoredState("arcade.gauntlet.stats", "");
  const gauntletStats = readStats(gauntletStatsStored);
  // Guess the player first, on the left (Matthew); the hero's button also goes to the first unsolved one in this order.
  const withGames = (game: Game, a: DailyStats, b: DailyStats) => ({ game, games: [{ key: DAILY_GAMES[0], stats: a }, { key: DAILY_GAMES[1], stats: b }] });
  const daily = [withGames(PLAYER, playerA, playerB), withGames(MAJOR, majorA, majorB)];
  const all = [...daily.flatMap((d) => d.games.map((g) => ({ href: `${d.game.href}?game=${g.key}`, stats: g.stats }))), { href: GAUNTLET_GAME.href, stats: gauntletStats }];
  const done = all.filter((d) => d.stats.last === day);
  const streak = Math.max(...all.map((d) => liveStreak(d.stats, day)));
  const nextHref = all.find((d) => d.stats.last !== day)?.href ?? HL.href;
  // A card goes to its first game not played today; its stamp is a ✓ once every game is solved, a ✗ once all are played.
  const cardOf = (d: (typeof daily)[number]) => {
    const open = d.games.find((g) => g.stats.last !== day);
    const stamp: Stamp = open ? "waiting" : d.games.every((g) => g.stats.won) ? "won" : "missed";
    const key = (open ?? d.games[0]).key;
    const sides = d.game === MAJOR ? finals[key] : undefined;
    return { game: { ...d.game, href: `${d.game.href}?game=${key}`, art: sides?.length === 2 && sides.every((x) => x.icon) ? <FinalsArt sides={sides} /> : d.game.art }, stamp };
  };
  const dailyChip = (d: (typeof daily)[number]) => (
    <span className="ah-games">
      {d.games.map(({ key, stats }) => (
        <span key={key} data-day={stats.last !== day ? undefined : stats.won ? "won" : "missed"}>
          <i />
          {GAMES[key].short}
          {stats.last === day && <span className="sr-only">{t(stats.won ? "history.arcade.tile.solved" : "history.arcade.tile.missed")}</span>}
        </span>
      ))}
    </span>
  );
  // Round 1256: no "Set your first score" on every game you haven't played: a page full of it looked unused.
  const bestChip = (n: number, text: string) => (n > 0 ? <><Icon name="star" filled /> {text}</> : null);

  return (
    <div className="flex flex-col gap-7">
      <header className="ah-hero">
        <div className="ah-marquee">
          {/* Pictures from the games: React!, the L-cancel trainer, the replay player. */}
          <span aria-hidden="true" className="ah-strips">
            {["react", "l-cancel", "replay"].map((name) => <span key={name}><GamePhoto name={name} fallback={null} eager /></span>)}
          </span>
          <div className="ah-hero-main">
            <p className="ah-eyebrow">{t("history.arcade.card.tag")}</p>
            <p className="ah-logo">{t("history.arcade.title")}</p>
            <Link href={nextHref} className="btn btn-lg btn-primary">
              <Icon name="triangleRight" />
              {t(done.length < all.length ? "history.arcade.hero.cta" : "history.arcade.hero.keep")}
            </Link>
            {last && (
              <Link href={last.href} className="ah-again">
                <Icon name="refresh" /> {t("history.arcade.hero.again", { game: last.title })}
              </Link>
            )}
          </div>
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
            <dd>{streak > 0 ? <><Icon name="flame" filled /> {streak}</> : "0"}</dd>
          </div>
          <div>
            <dt>{t("history.arcade.hero.next")}</dt>
            <dd>
              <NextPuzzle bare className="" />
            </dd>
          </div>
        </dl>
      </header>
      <JumpBar />

      <Shelf id="arcade-daily" title="history.arcade.sec.daily" count={3} big>
        {daily.map((d, i) => {
          const card = cardOf(d);
          return <GameCard key={d.game.href} game={card.game} i={i} badge={`${t("history.arcade.daily")} #${day}`} stamp={card.stamp} chip={dailyChip(d)} />;
        })}
        <GameCard game={GAUNTLET_GAME} i={2} badge={`${t("history.arcade.daily")} #${day}`} stamp={gauntletDone ? "won" : "waiting"} chip={gauntletDone ? <><Icon name="check" /> {gauntletRun.filter(Boolean).length}/{GAUNTLET.length}</> : gauntletRun.length > 0 ? <><Icon name="triangleRight" /> {gauntletRun.length}/{GAUNTLET.length}</> : null} />
      </Shelf>

      {/* No game knowledge needed: results, players and stages. */}
      <Shelf id="arcade-trivia" title="history.arcade.sec.trivia" count={4}>
        <GameCard game={SETS} i={0} chip={bestChip(Number(setsBest), t("history.arcade.sets.best", { n: Number(setsBest), total: SETS_PER_ROUND }))} />
        <GameCard game={HL} i={1} chip={bestChip(Number(hlBest), t("history.arcade.hl.best", { n: Number(hlBest) }))} />
        <GameCard game={NAME} i={2} chip={bestChip(Number(nameBest), t("history.arcade.sets.best", { n: Number(nameBest), total: 10 }))} />
        <GameCard game={STAGE} i={3} chip={bestChip(Number(stageBest), t("history.arcade.sets.best", { n: Number(stageBest), total: 10 }))} />
      </Shelf>

      {/* The frame-data quizzes: Melee, Ultimate and Project+. Matthew's order. */}
      <Shelf id="arcade-frames" title="history.arcade.sec.frames" count={QUIZZES.length}>
        {QUIZZES.map((quiz, i) => (
          <QuizCard key={quiz.href} quiz={quiz} i={i} />
        ))}
      </Shelf>

      <Shelf id="arcade-melee" title="history.arcade.sec.trainers" count={10}>
        <GameCard game={DI} i={0} chip={bestChip(Number(diBest), t("history.arcade.hl.best", { n: Number(diBest) }))} />
        <GameCard game={TECH} i={1} chip={bestChip(Number(techBest), t("history.arcade.hl.best", { n: Number(techBest) }))} />
        <GameCard game={LCANCEL} i={2} chip={bestChip(Number(lcancelBest), t("history.arcade.sets.best", { n: Number(lcancelBest), total: 10 }))} />
        <GameCard game={SHORTHOP} i={3} chip={bestChip(Number(shorthopBest), t("history.arcade.sets.best", { n: Number(shorthopBest), total: 10 }))} />
        <GameCard game={POWERSHIELD} i={4} chip={bestChip(psBest, t("history.arcade.sets.best", { n: psBest, total: 10 }))} />
        <GameCard game={WOBBLE} i={5} chip={bestChip(Number(wobbleBest), t("history.arcade.wob.best", { n: Number(wobbleBest) }))} />
        <GameCard game={REACT} i={6} chip={bestChip(Number(reactBest), t("history.arcade.sets.best", { n: Number(reactBest), total: 10 }))} />
        <GameCard game={PUNISH} i={7} chip={bestChip(Number(punishBest), t("history.arcade.sets.best", { n: Number(punishBest), total: 10 }))} />
        <GameCard game={EXCHANGE} i={8} chip={bestChip(Number(exchangeBest), t("history.arcade.sets.best", { n: Number(exchangeBest), total: 10 }))} />
        <GameCard game={REPLAY} i={9} chip={null} />
      </Shelf>

      <Shelf id="arcade-ult" title="history.arcade.sec.ult" count={7}>
        <GameCard game={ULT_DI} i={0} chip={null} />
        <GameCard game={PARRY} i={1} chip={bestChip(Number(parryBest), t("history.arcade.sets.best", { n: Number(parryBest), total: 10 }))} />
        <GameCard game={UTECH} i={2} chip={bestChip(Number(utechBest), t("history.arcade.sets.best", { n: Number(utechBest), total: 10 }))} />
        <GameCard game={TECHREAD} i={3} chip={bestChip(Number(techreadBest), t("history.arcade.sets.best", { n: Number(techreadBest), total: 10 }))} />
        <GameCard game={LEDGE} i={4} chip={bestChip(Number(ledgeBest), t("history.arcade.sets.best", { n: Number(ledgeBest), total: 10 }))} />
        <GameCard game={GETUP} i={5} chip={bestChip(Number(getupBest), t("history.arcade.sets.best", { n: Number(getupBest), total: 10 }))} />
        <GameCard game={DODGE} i={6} chip={bestChip(Number(dodgeBest), t("history.arcade.sets.best", { n: Number(dodgeBest), total: 10 }))} />
      </Shelf>

      {/* Round 1165: the look of every game's pictures, set here too; at the bottom since round 1539. */}
      <DetailSwitch />
      {/* Round 1395: the trainers take a GameCube controller (and most others). */}
      <p className="-mt-3 text-meta text-muted">
        {t("history.arcade.pad.hub")}{" "}
        <Link href="/controller" className="link">
          {t("history.arcade.pad.hubLink")}
        </Link>
      </p>
    </div>
  );
}

/** The last game played, if it's one of the Arcade's own pages. */
function readLast(stored: string): { href: string; title: string } | null {
  try {
    const v = JSON.parse(stored) as { href?: unknown; title?: unknown };
    return typeof v.href === "string" && v.href.startsWith("/arcade/") && typeof v.title === "string" && v.title ? { href: v.href, title: v.title } : null;
  } catch {
    return null;
  }
}
