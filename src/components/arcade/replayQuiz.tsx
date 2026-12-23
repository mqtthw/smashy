"use client";
// What the Arcade's replay games share (round 1148: Call the punish and Who won the exchange?): picking a real
// tournament game from Lunar Melee, and a clip of it that plays up to a stop, holds there while the question is open,
// and plays the rest once it's answered. Lunar is asked by the visitor's browser (as the replay browser does, each
// answer kept for the page's life); each game's file comes through Smashy's replay route (kept by the CDN).
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { clipChallengeCode, gameSeed, newSeed, readClipChallenge, seededStream } from "@/lib/arcadeChallenge";
import { AnswerKeys, Confetti, KeyNum, Pips, Reveal, Missed, type MissedItem } from "@/components/arcade/ArcadeBits";
import type { QuizLook } from "@/components/arcade/ArcadeArt";
import { useFigures, usePlayback } from "@/components/slippi/replayHooks";
import NewTab from "@/components/ui/NewTab";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { onCostumes } from "@/lib/costume";
import { Land, NextGame, shareResult } from "@/components/arcade/play";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { onLiveStage } from "@/lib/liveStage";
import { LUNAR_SITE, fetchLunarReplay, lunarWatchPath } from "@/lib/lunar";
import { LUNAR_PAGE, askLunar, gamesUrl, parseLunarGames, parseLunarTournaments, tournamentsUrl, type LunarGameRow, type LunarTournament } from "@/lib/lunarBrowse";
import { DEFAULT_DRAW, drawReplay, replayPicturesIn, type Cam } from "@/lib/replayDraw";
import { hitSpark } from "@/lib/hitSpark";
import { onReplayEffects } from "@/lib/replayEffects";
import { onReplayItems } from "@/lib/replayItems";
import { onReplayPlatform } from "@/lib/replayPlatform";
import { comboName, meleeCharacterName } from "@/lib/lunarCombos";
import { sliceWatch } from "@/lib/replayClip";
import type { Watch } from "@/lib/replayWatch";
import { onStageArt } from "@/lib/stageDraw";
import { useStoredState } from "@/lib/useStoredState";

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/**
 * A random one-on-one tournament game, not one already played this visit. Round 1153: from Lunar's 30 newest
 * tournaments and its 100 with the most games, a series picked at random first (so a weekly's many nights count once,
 * and no one organiser fills the game), then one of its tournaments, then a game from a random page of its games.
 */
async function randomGame(seen: Set<string>): Promise<LunarGameRow | null> {
  const lists = await Promise.allSettled([askLunar(tournamentsUrl("", 1)), askLunar(tournamentsUrl("", 1, "games", 100))]);
  const series = new Map<string, LunarTournament[]>();
  for (const l of lists) {
    if (l.status !== "fulfilled") continue;
    for (const t of parseLunarTournaments(l.value).tournaments) {
      if (t.games < 20) continue;
      const list = series.get(t.series) ?? [];
      if (!list.some((x) => x.key === t.key)) list.push(t);
      series.set(t.series, list);
    }
  }
  const all = [...series.values()];
  for (let tries = 0; tries < 4 && all.length; tries++) {
    const t = pick(pick(all));
    const page = 1 + Math.floor(Math.random() * Math.min(20, Math.ceil(t.games / LUNAR_PAGE)));
    const url = gamesUrl({ tournament: t.key }, page);
    if (!url) continue;
    const games = parseLunarGames(await askLunar(url)).games.filter((g) => !seen.has(g.replayId) && g.sides.every((s) => s.character));
    if (games.length) return pick(games);
  }
  return null;
}

/** One more game, read for watching (null when its file couldn't be read). Rejects when Lunar has none to give. */
export async function nextLunarGame(seen: Set<string>): Promise<{ game: LunarGameRow; watch: Watch } | null> {
  const game = await randomGame(seen);
  if (!game) throw new Error("no games");
  seen.add(game.replayId);
  const { readForWatching } = await import("@/lib/replayWatch");
  const r = await readForWatching(await fetchLunarReplay(game.replayId));
  return "watch" in r ? { game, watch: r.watch } : null;
}

/**
 * Questions kept a game or two ahead: while started and fewer than two are waiting (and the round still needs them),
 * the next game is read and `make` turns it into questions. After four games in a row give none, `failed`.
 */
export type GameSource = (seen: Set<string>) => Promise<{ game: LunarGameRow; watch: Watch } | null>;

export function useReplayQueue<Q>(started: boolean, need: number, make: (g: { game: LunarGameRow; watch: Watch }) => Q[], source: GameSource = nextLunarGame) {
  const [queue, setQueue] = useState<Q[]>([]);
  const [failed, setFailed] = useState(false);
  const seen = useRef(new Set<string>());
  const fetching = useRef(false);
  const [tick, setTick] = useState(0);
  const maker = useRef(make);
  useEffect(() => {
    maker.current = make;
  }, [make]);
  useEffect(() => {
    if (!started || failed || fetching.current || queue.length >= Math.min(2, need)) return;
    fetching.current = true;
    let misses = 0;
    const more = (): Promise<void> =>
      source(seen.current).then((g) => {
        const qs = g ? maker.current(g) : [];
        if (qs.length) setQueue((list) => [...list, ...qs]);
        else if (++misses < 4) return more();
        else setFailed(true);
      });
    // Round 1347: one more go after a network slip before giving up (one failed request used to end the quiz).
    more()
      .catch(() => more())
      .catch(() => setFailed(true))
      .finally(() => {
        fetching.current = false;
        setTick((n) => n + 1); // looks again: the round may need more
      });
  }, [started, failed, tick, queue.length, need, source]);
  const shift = useCallback(() => setQueue((list) => list.slice(1)), []);
  const retry = useCallback(() => setFailed(false), []);
  return { current: queue[0] ?? null, shift, failed, retry };
}

/**
 * The clip: plays up to the stop, holds there while the question is open, then plays the rest once it's answered.
 * `inputs` draws each player's controller and `speed` slows it (round 1185: the glossary's demonstrations).
 */
export function ReplayQuizClip({ watch, stop, revealed, onLoaded, loop = false, inputs = false, speed = 1, noSwitch = false, calm = false }: { /** Waits for Play for people who ask for less motion (a clip nobody pressed Play for, round 1625). */ calm?: boolean; watch: Watch; stop: number; revealed: boolean; onLoaded: () => void; loop?: boolean; inputs?: boolean; speed?: number; noSwitch?: boolean }) {
  const t = useT();
  const { figures, ready } = useFigures(watch);
  const [warm, setWarm] = useState(false);
  const [frame, setFrame] = useState(0);
  // Wants to play (off once it reaches the end), and has reached the stop.
  const [run, setRun] = useState(true);
  const [atStop, setAtStop] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Cam>(null);
  const shown = useRef(0);
  const opts = useMemo(() => ({ ...DEFAULT_DRAW, hud: true, inputs }), [inputs]);
  const open = useRef(!revealed);
  useEffect(() => {
    open.current = !revealed;
  }, [revealed]);

  const paint = useCallback(
    (f: number) => {
      // Held at the stop until the question is answered.
      if (!loop && open.current && f > stop) {
        f = stop;
        shown.current = stop;
        setAtStop(true);
      }
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const W = c.clientWidth;
      const H = c.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cam.current = drawReplay(ctx, W, H, watch, f, figures, cam.current, opts);
    },
    [watch, figures, opts, stop, loop],
  );
  useEffect(() => {
    shown.current = frame;
    paint(frame);
  }, [paint, frame]);
  const live = useMemo(() => ({ frame: shown, paint }), [paint]);
  // Answered: the rest plays on from the stop.
  const playing = warm && run && (loop || revealed || !atStop);
  usePlayback(watch.frames, playing, speed, setFrame, setRun, null, loop, live);

  // Starts once every picture the clip shows is in (no outlines part way through), or after eight seconds.
  useEffect(() => {
    if (!ready || warm) return;
    const began = performance.now();
    const id = window.setInterval(() => {
      if (replayPicturesIn(watch, figures, 0, watch.frames - 1) || performance.now() - began > 8000) {
        clearInterval(id);
        if (calm && window.matchMedia("(prefers-reduced-motion: reduce)").matches) setRun(false);
        setWarm(true);
        onLoaded();
      }
    }, 150);
    return () => clearInterval(id);
  }, [ready, warm, watch, figures, onLoaded, calm]);
  useEffect(() => {
    const draw = () => paint(shown.current);
    window.addEventListener("resize", draw);
    const stops = [onStageArt(draw), onLiveStage(draw), onReplayEffects(draw), onReplayItems(draw), onReplayPlatform(draw), onCostumes(draw)];
    return () => {
      window.removeEventListener("resize", draw);
      for (const s of stops) s();
    };
  }, [paint]);

  const again = () => {
    shown.current = 0;
    setFrame(0);
    setRun(true);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="relative overflow-hidden rounded border border-white/15 bg-(--inset)">
        <canvas ref={canvas} className="block aspect-[16/10] w-full" role="img" aria-label={t("play.watch.canvas", { stage: watch.stageName })} />
        {!warm && <p className="absolute inset-0 grid place-items-center text-meta text-muted" role="status">{t("play.watch.loadingFigures")}</p>}
        {warm && !loop && !revealed && frame >= stop && <p className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-meta font-bold text-white"><Icon name="pause" /> {t("history.arcade.punish.paused")}</p>}
        {/* A clip that goes round and round can be stopped (round 1625). On the picture, so nothing under it moves down. */}
        {warm && loop && (
          <button type="button" onClick={() => setRun(!run)} aria-label={t(run ? "history.arcade.fq.replay.pause" : "history.arcade.fq.replay.play")} className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded bg-black/70 text-meta font-bold text-white">
            <Icon name={run ? "pause" : "triangleRight"} />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!noSwitch && <DetailSwitch />}
        {revealed && warm && !playing && (
          <button type="button" onClick={again} className="btn btn-sm btn-outline ml-auto"><Icon name="refresh" /> {t("history.arcade.punish.again")}</button>
        )}
      </div>
    </div>
  );
}

/** Lunar's credit, as it asks for where its data is shown. */
export function LunarCredit() {
  const t = useT();
  return (
    <a href={LUNAR_SITE} target="_blank" rel="noopener noreferrer" className="self-start text-meta text-muted hover:underline">
      {t("play.watch.lunar.credit")}
      <NewTab />
    </a>
  );
}

/**
 * The players' names as Smashy shows another site's names (lib/lunarCombos.ts): through the word filter, or the
 * character's name and port when one isn't fit to show or there is none (round 1153: older console games carry no
 * names, and the replay reader then says "Port 1"). Done on the clip itself, so the picture's own name tags match.
 */
export function fitNames(w: Watch, instead?: Record<number, string>): Watch {
  const named = (t: Watch["tracks"][number]) => instead?.[t.port] ?? (/^Port \d$/.test(t.name) ? null : comboName(t.name));
  return { ...w, tracks: w.tracks.map((t) => ({ ...t, name: named(t) ?? `${meleeCharacterName(t.character) ?? "?"} (P${t.port})` })) };
}

const noChange = () => () => {};

/** Questions a round. */
export const REPLAY_ROUND = 10;

/** A question from a game: the stretch it plays (frames of the whole game) and where it stops to ask. */
export type ReplayAsk = {
  from: number;
  to: number;
  stop: number;
  /** Plays round and round until answered, instead of stopping (Name the player). */
  loop?: boolean;
  /** Names to show instead of the players' own, by port (Name the player hides who's playing). */
  names?: Record<number, string>;
};
type Ready<Q> = { q: Q; watch: Watch; game: LunarGameRow; key: string };
export type Asked<C extends string> = {
  question: React.ReactNode;
  choices: { key: C; label: React.ReactNode }[];
  answer: C;
  why: React.ReactNode;
  wide?: boolean;
  /** A second, bonus question asked after the first is answered and before the clip plays on (round 1368). It doesn't change the score. */
  follow?: { question: React.ReactNode; choices: { key: string; label: React.ReactNode }[]; answer: string };
};

/**
 * A replay quiz: a start screen, ten questions (each a clip that stops, the choices, then the rest plays), and the score
 * at the end, the best kept in this browser under `best`. Each game gives its questions (`make`, from a whole game) and
 * how one is asked (`ask`, given the clip cut for it).
 */
export function ReplayQuiz<Q extends ReplayAsk, C extends string>({ look, best: bestKey, path, how, ranks, make, ask, source, finding = "history.arcade.punish.finding" }: {
  look: QuizLook;
  best: string;
  path: string;
  how: MessageKey;
  ranks: [MessageKey, MessageKey, MessageKey];
  /** The questions a game gives; `rand` is the same for the same game in the same round (round 1370: challenge links). */
  make: (watch: Watch, rand: () => number) => Q[];
  /** Where games come from (a random tournament game when not given). */
  source?: GameSource;
  /** The line shown while a game loads. */
  finding?: MessageKey;
  ask: (q: Q, clip: Watch) => Asked<C>;
}) {
  const t = useT();
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [picked, setPicked] = useState<C | null>(null);
  const [picked2, setPicked2] = useState<string | null>(null);
  const [bonus, setBonus] = useState<boolean[]>([]);
  const [missed, setMissed] = useState<MissedItem[]>([]); // round 1366
  const [loaded, setLoaded] = useState(false);
  const [bestStored, setBest] = useStoredState(bestKey, "0");
  const best = Number(bestStored) || 0;
  // round 1370: challenge a friend. Every game's questions are made from the round's seed and the game's id, so a
  // link naming the games and where each question stops deals the same ten (lib/arcadeChallenge.ts). A link's games
  // are read first, in order; after them (or when Lunar no longer has one) games come as usual.
  const search = useSyncExternalStore(noChange, () => window.location.search, () => "");
  const linked = useMemo(() => readClipChallenge(search, REPLAY_ROUND), [search]);
  // Picked when Play is pressed (a random number while the page is built would be the same for everyone).
  const [ownSeed, setOwnSeed] = useState(0);
  const seed = linked ? linked.seed : ownSeed;
  const [round, setRound] = useState(0);
  const forced = linked && round === 0 ? linked : null;
  const linkedAt = useRef(0);
  const asked10 = useRef<{ id: string; stop: number }[]>([]);
  const games = useCallback<GameSource>(
    async (seen) => {
      const next = linked?.games[linkedAt.current];
      if (!next) return (source ?? nextLunarGame)(seen);
      linkedAt.current++;
      seen.add(next.id);
      const { readForWatching } = await import("@/lib/replayWatch");
      const r = await readForWatching(await fetchLunarReplay(next.id));
      const game = { replayId: next.id, setId: null, setGame: null, stage: null, startAt: null, tournament: null, source: null, sides: [] } as unknown as LunarGameRow;
      return "watch" in r ? { game, watch: r.watch } : null;
    },
    [linked, source],
  );
  const makeReady = useCallback(
    ({ game, watch }: { game: LunarGameRow; watch: Watch }): Ready<Q>[] => {
      const all = make(watch, seededStream(gameSeed(seed, game.replayId)));
      const stops = linked?.games.find((g) => g.id === game.replayId)?.stops;
      const list = stops ? stops.flatMap((at) => all.find((q) => q.stop === at) ?? []) : all;
      return list.map((q) => ({ q, game, key: `${game.replayId}-${q.stop}`, watch: fitNames(sliceWatch(watch, q.from, q.to), q.names) }));
    },
    [make, seed, linked],
  );
  const { current, shift, failed, retry } = useReplayQueue(started, REPLAY_ROUND - answers.length, makeReady, games);
  const finished = answers.length >= REPLAY_ROUND && !picked;
  const score = answers.filter(Boolean).length;
  const onLoaded = useCallback(() => setLoaded(true), []);
  const asked = current ? ask(current.q, current.watch) : null;
  // The clip plays on once everything asked about it is answered.
  const answered = picked !== null && (!asked?.follow || picked2 !== null);

  const grid = useRef<HTMLDivElement>(null);
  const said = useId();
  const pick = (c: C) => {
    if (!asked || picked || !loaded) return;
    if (c === asked.answer) hitSpark(grid.current?.querySelectorAll("button")[asked.choices.findIndex((x) => x.key === c)]);
    const next = [...answers, c === asked.answer];
    setPicked(c);
    setAnswers(next);
    if (current) asked10.current.push({ id: current.game.replayId, stop: current.q.stop });
    if (c !== asked.answer && current) setMissed((m) => [...m, { q: asked.question, lines: [asked.why, [current.game.tournament, current.game.stage].filter(Boolean).join(" · ")], href: lunarWatchPath(current.game.replayId, current.game.setId), link: t("history.arcade.punish.whole") }]);
    if (next.length >= REPLAY_ROUND && next.filter(Boolean).length > best) setBest(String(next.filter(Boolean).length));
  };
  const pick2 = (c: string) => {
    if (!asked?.follow || !picked || picked2) return;
    setPicked2(c);
    setBonus((b) => [...b, c === asked.follow!.answer]);
  };
  const next = () => {
    setPicked(null);
    setPicked2(null);
    setLoaded(false);
    shift();
  };
  // The last answer's Next already moved on to a fresh clip, so a new round starts on it (round 1347: it was thrown away).
  const restart = () => {
    setMissed([]);
    setBonus([]);
    setAnswers([]);
    asked10.current = [];
    setRound((n) => n + 1);
  };
  const challenge = async () => {
    const games: { id: string; stops: number[] }[] = [];
    for (const q of asked10.current) {
      if (games.at(-1)?.id === q.id) games.at(-1)!.stops.push(q.stop);
      else games.push({ id: q.id, stops: [q.stop] });
    }
    await shareResult(`${t("history.arcade.ch.text", { title: t(look.title), n: score, total: REPLAY_ROUND })}\nhttps://smashy.gg${path}?c=${clipChallengeCode({ seed, score, games })}`, t("history.arcade.ch.copied"), t("ui.shareFailed"));
  };
  const share = () => shareResult(`${t(look.title)} ${score}/${answers.length}\n${answers.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg${path}`, t("ui.copied"), t("ui.shareFailed"));

  const style = { "--tile": look.color } as React.CSSProperties;
  if (!started) {
    return (
      <div className="arcade-start flex flex-col gap-3 p-4 sm:p-5" style={style}>
        <p className="text-sm">{t(how)}</p>
        {forced && <p className="text-sm font-semibold">{t("history.arcade.ch.intro", { n: forced.score, total: REPLAY_ROUND })}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => { setOwnSeed(newSeed()); setStarted(true); }} className="arcade-promo-btn arcade-start-play">{t("history.arcade.play")} <Icon name="arrowRight" /></button>
          {best > 0 && <span className="arcade-start-best"><Icon name="star" filled /> {t("history.arcade.sets.best", { n: best, total: REPLAY_ROUND })}</span>}
        </div>
        <LunarCredit />
      </div>
    );
  }
  if (finished) {
    return (
      <div className="arcade-pop arcade-start relative flex flex-col gap-4 p-4 sm:p-5" role="status" style={style}>
        {score >= 8 && <Confetti />}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-5xl font-black italic tabular-nums leading-none"><span className="arcade-bump">{score}</span><span className="text-2xl text-muted">/{answers.length}</span></p>
            <p className="mt-1 text-lg font-bold">{t(score >= 8 ? ranks[0] : score >= 5 ? ranks[1] : ranks[2])}</p>
          </div>
          <Pips results={answers} total={answers.length} />
        </div>
        {bonus.length > 0 && <p className="text-sm font-semibold">{t("history.arcade.exchange.bonus", { n: bonus.filter(Boolean).length, total: bonus.length })}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={restart} autoFocus className="arcade-promo-btn arcade-start-play">{t("history.arcade.hl.again")} <Icon name="arrowRight" /></button>
          <span className="arcade-start-best"><Icon name="star" filled /> {t("history.arcade.sets.best", { n: Math.max(best, score), total: REPLAY_ROUND })}</span>
          <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
          <button type="button" onClick={challenge} className="btn btn-md btn-outline">{t("history.arcade.ch.send")}</button>
          <NextGame after={path} />
        </div>
        {forced && <p className="text-sm font-semibold">{t(score > forced.score ? "history.arcade.ch.won" : score === forced.score ? "history.arcade.ch.tied" : "history.arcade.ch.lost", { n: forced.score, total: REPLAY_ROUND })}</p>}
        <Missed items={missed} />
      </div>
    );
  }
  if (failed && !current)
    return (
      <div className="card flex flex-wrap items-center gap-3 p-4" role="alert">
        <p className="text-sm text-danger">{t("history.arcade.punish.failed")}</p>
        <button type="button" onClick={retry} className="btn btn-sm btn-outline">{t("browse.tryAgain")}</button>
      </div>
    );

  const shownAt = Math.min(answers.length - (picked ? 1 : 0), REPLAY_ROUND - 1);
  return (
    <div className="flex flex-col gap-3" style={style}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: shownAt + 1, total: REPLAY_ROUND })}</p>
        <Pips results={answers} total={REPLAY_ROUND} />
      </div>
      {current && asked ? (
        <>
          <ReplayQuizClip key={current.key} noSwitch watch={current.watch} stop={current.q.stop - current.q.from} revealed={answered} onLoaded={onLoaded} loop={current.q.loop} />
          <Land key={`q-${current.key}`} as="h2" scroll={false} className="text-base font-bold">{asked.question}</Land>
          <div ref={grid} className={`grid gap-2 ${asked.wide ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2"}`}>
            {!picked && loaded && <AnswerKeys keys={asked.choices.map((c) => c.key)} pick={pick} />}
            {asked.choices.map((c, i) => {
              const state = !picked ? "" : c.key === asked.answer ? "arcade-right" : c.key === picked ? "arcade-wrong" : "";
              return (
                <button key={c.key} type="button" onClick={() => pick(c.key)} disabled={picked !== null || !loaded} className={`card arcade-answer min-h-12 px-3 py-2 text-center text-sm font-bold ${state}`}>
                  {c.label}
                  {!picked && <> <KeyNum n={i + 1} /></>}
                </button>
              );
            })}
          </div>
          {picked && asked.follow && (
            <>
              <Land as="h2" className="arcade-pop text-base font-bold">{asked.follow.question}</Land>
              <div className="grid grid-cols-2 gap-2">
                {!picked2 && <AnswerKeys keys={asked.follow.choices.map((c) => c.key)} pick={pick2} />}
                {asked.follow.choices.map((c, i) => {
                  const state = !picked2 ? "" : c.key === asked.follow!.answer ? "arcade-right" : c.key === picked2 ? "arcade-wrong" : "";
                  return (
                    <button key={c.key} type="button" onClick={() => pick2(c.key)} disabled={picked2 !== null} className={`card arcade-answer min-h-12 px-3 py-2 text-center text-sm font-bold ${state}`}>
                      {c.label}
                      {!picked2 && <> <KeyNum n={i + 1} /></>}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {answered && (
            <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
              <p id={said} className="text-sm font-semibold">
                {answers.at(-1) ? t("history.arcade.hl.right") : t("history.arcade.sets.wrong")} {asked.why}
              </p>
              <button type="button" onClick={next} autoFocus aria-describedby={said} className="btn btn-md btn-inverse">{t(answers.length >= REPLAY_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}</button>
              <Link href={lunarWatchPath(current.game.replayId, current.game.setId)} className="text-sm font-semibold text-brand">{t("history.arcade.punish.whole")}</Link>
            </Reveal>
          )}
          <p className="text-meta text-muted">{[current.game.tournament, current.game.stage].filter(Boolean).join(" · ")}</p>
        </>
      ) : (
        <div className="grid aspect-[16/10] w-full place-items-center rounded border border-white/15 bg-(--inset) text-sm text-white/70" role="status">{t(finding)}</div>
      )}
      {/* Round 1347: under the answers (between the clip and them it pushed the answers off a phone's screen). */}
      <DetailSwitch />
      <LunarCredit />
    </div>
  );
}

/** A port's player in a clip: their name and character (Slippi's number for who they picked). */
export const playerOf = (w: Watch, port: number) => w.tracks.find((tr) => tr.port === port && !tr.follower) ?? null;
export const nameOf = (w: Watch, port: number) => playerOf(w, port)?.name ?? `P${port}`;
