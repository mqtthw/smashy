"use client";
// The Arcade's three Melee knowledge quizzes on one screen (round 955; the questions are made in
// lib/frameGames.ts from numbers read from the game). Ten questions a round, one at a time: pick an answer, see
// why, move on; a score out of ten at the end, greeted like Who won this set?, and the best kept in the browser.
// - frames: Which is faster? (two moves; which comes out sooner)
// - move: Guess the move (the move's frames as a strip, each separate hit with its damage; four choices)
// - kill: Does it kill? (the hit set up on its stage with both characters; yes or no; then the launch is flown);
//   Melee or Ultimate (round 963: Ultimate's rules from the Smash Ultimate Calculator, lib/ultimateKill.ts), or
//   Project+ (round 1191: its numbers read from Matthew's copy of the mod, lib/pplusKill.ts)
// - shield: Which is safer on shield? (two Ultimate moves hit a shield; which leaves its user less behind)
// Since round 968 Which is faster? and Guess the move can be asked about Ultimate too (lib/ultimateFrames.ts), and
// Which is safer on shield? is Ultimate's own (Matthew picked it over "can they shield-grab it?" and "how minus").
// Since round 1193 they can be asked about Project+ as well (lib/pplusFrames.ts; frames worked out from the mod's
// own move scripts).
// Round 971 (Matthew, of the old start screen: "feels vibe coded and a user would quickly get disinterested"): the
// start and end screens are a title card like the hub's (its picture, the title over it, one line), big buttons for
// the game and Play, and the how-to and the notes on the numbers folded away.
// Round 958 (Matthew: no "which does more damage" in a game about speed; Guess the move "could use more data" and
// hid the gap between a move's hits; Does it kill? was "boring without any visuals").
// Round 1162 (docs/arcade-games-plan.md game 7, Matthew: "could tie in with the games we have"): Guess the move's
// "Hitboxes only" for Melee, where the question is the move's own hitboxes from the game playing on their own (no
// character, no frame strip); the strip and the whole move show once answered. A best score of its own.
import Icon from "@/components/ui/Icon";
import dynamic from "next/dynamic";
import { useEffect, useId, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { challengeCode, newSeed, readChallenge, seededStream } from "@/lib/arcadeChallenge";
import ArcadeBoard from "@/components/arcade/ArcadeBoard";
import { GAUNTLET_LOOK, QUIZ_LOOK } from "@/components/arcade/ArcadeArt";
import { AnswerKeys, Confetti, KeyNum, NextPuzzle, Pips, Reveal } from "@/components/arcade/ArcadeBits";
import OtherDaily from "@/components/arcade/OtherDaily";
import { Land, NextGame, shareResult } from "@/components/arcade/play";
import { showToast } from "@/components/ui/Toaster";
import { GAUNTLET, addResult, dayNumber, readStats, runDay, savedRun, setsRank, setsShare, type SetsRank } from "@/lib/arcade";
import { characterName } from "@/lib/characters";
import { passedTopAlive } from "@/lib/diSurvival";
import { QUIZ_LENGTH, REDRAWS, askedBefore, newDuel, newKillQuestion, newMoveGuess, toKillView, type Duel, type MoveGuess } from "@/lib/frameGames";
import { hasGameFile } from "@/lib/gameFiles";
import { GAMES, type GameKey } from "@/lib/games";
import type { MessageKey } from "@/lib/i18n/base";
import { hitSpark } from "@/lib/hitSpark";
import { useT } from "@/lib/i18n/client";
import { stockIconUrl } from "@/lib/mainBadge";
import type { MoveChar, MoveData, MoveKey } from "@/lib/meleeMoves.data";
import type { ShieldDuel, UltMoveData } from "@/lib/ultimateFrames";
import type { KillView } from "@/lib/ultimateKill";
import { useUltPose, type UltPose } from "@/components/arcade/useUltPose";
import { loadFx, type Fx } from "@/lib/ultEffects";
import { FIGHTER_DETAIL_KEY } from "@/lib/outlines";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { usePageShown } from "@/lib/usePageShown";
import { useStoredState } from "@/lib/useStoredState";

// Melee's Does it kill? picture (round 1001): the real stage, moves and hit poses, loaded with its data only when a
// Melee question is shown.
const KillScene = dynamic(() => import("@/components/arcade/KillScene"), { ssr: false, loading: () => <div className="card w-full" style={{ aspectRatio: "640 / 340" }} /> });
// The move as the game plays it, after a Melee answer in Guess the move and Which is faster? (round 1027).
const MoveReplay = dynamic(() => import("@/components/arcade/MoveReplay"), { ssr: false });

export type QuizKind = "frames" | "move" | "kill" | "shield";
type Question = { kind: "frames"; q: Duel; game: GameKey } | { kind: "move"; q: MoveGuess; game: GameKey } | { kind: "kill"; q: KillView } | { kind: "shield"; q: ShieldDuel };
/** Misses that end an endless run. */
const ENDLESS_LIVES = 3;
/** What a question asks (two moves in either order; a character's move; a move on a victim on a stage). */
const questionKey = (x: Question): string =>
  x.kind === "move" ? `${x.q.char}:${x.q.answer}` : x.kind === "kill" ? `${x.q.attacker}:${x.q.move}:${x.q.victim}:${x.q.stage.name}` : [x.q.a, x.q.b].map((m) => `${m.char}:${m.move}`).sort().join("|");
/** Melee's questions, made right here (Ultimate's data is fetched when asked for). */
const MAKE: Record<Exclude<QuizKind, "shield">, (hard: boolean, rand: () => number) => Question> = {
  frames: (_, rand) => ({ kind: "frames", q: newDuel(rand), game: "melee" }),
  move: (_, rand) => ({ kind: "move", q: newMoveGuess(rand), game: "melee" }),
  kill: (hard, rand) => ({ kind: "kill", q: toKillView(newKillQuestion(rand, hard)) }),
};
const noChange = () => () => {};
const NOTE: Record<QuizKind, { melee: MessageKey; ultimate: MessageKey; pplus?: MessageKey }> = {
  frames: { melee: "history.arcade.fq.frames.note", ultimate: "history.arcade.fq.frames.noteUlt", pplus: "history.arcade.fq.frames.notePplus" },
  move: { melee: "history.arcade.fq.move.note", ultimate: "history.arcade.fq.move.noteUlt", pplus: "history.arcade.fq.move.notePplus" },
  kill: { melee: "history.arcade.fq.kill.note", ultimate: "history.arcade.fq.kill.noteUlt", pplus: "history.arcade.fq.kill.notePplus" },
  shield: { melee: "history.arcade.fq.shield.note", ultimate: "history.arcade.fq.shield.note" },
};
const RANK: Record<SetsRank, MessageKey> = { perfect: "history.arcade.fq.rank.perfect", top8: "history.arcade.sets.rank.top8", pools: "history.arcade.sets.rank.pools", out: "history.arcade.sets.rank.out" };
const MOVE: Record<MoveKey, MessageKey> = {
  jab: "history.arcade.mv.jab", dashAttack: "history.arcade.mv.dashAttack", ftilt: "history.arcade.mv.ftilt", utilt: "history.arcade.mv.utilt", dtilt: "history.arcade.mv.dtilt",
  fsmash: "history.arcade.mv.fsmash", usmash: "history.arcade.mv.usmash", dsmash: "history.arcade.mv.dsmash", nair: "history.arcade.mv.nair", fair: "history.arcade.mv.fair",
  bair: "history.arcade.mv.bair", uair: "history.arcade.mv.uair", dair: "history.arcade.mv.dair", grab: "history.arcade.mv.grab", dashGrab: "history.arcade.mv.dashGrab",
};
const who = (c: string, game: GameKey = "melee") => characterName(game, c) ?? c;
const icon = (c: string, game: GameKey = "melee") => stockIconUrl({ game, character: c });

/**
 * A move's frames as a row of boxes: grey for startup, each hit in its own colour on the frames it is out (with
 * the gaps between separate hits left dark), the rest until the character can act again. Under it, each hit's frames
 * and damage, and the frame the character is free on.
 */
// One colour per hit of a multi-hit move, in turn (round 962, Matthew: "multihit moves should have their different
// hitboxes represented by different colors because these ones tripped me up").
const HIT_COLORS = ["#ff5a4f", "#ffd447", "#5ad1ff", "#7dff9a", "#c58bff", "#ffa040"];
const hitColor = (i: number) => HIT_COLORS[i % HIT_COLORS.length];

function FrameStrip({ d, landing = null }: { d: MoveData; landing?: number | null }) {
  const t = useT();
  /** Which hit is out on a frame (-1: none). */
  const hitOn = (f: number) => d.hits.findIndex(([from, to]) => f >= from && f <= to);
  return (
    <div className="card flex flex-col gap-3 p-3">
      <div aria-hidden="true">
        <div className="flex gap-px">
          {Array.from({ length: d.total }, (_, i) => {
            const f = i + 1;
            return <span key={f} className="arcade-flip h-7 min-w-0 flex-1" style={{ "--i": i * 0.06, background: f < d.start ? "var(--line-strong)" : hitOn(f) >= 0 ? hitColor(hitOn(f)) : "#3d4170" } as React.CSSProperties} />;
          })}
        </div>
        {/* A number under every tenth frame. */}
        <div className="flex gap-px text-[10px] leading-4 text-muted">
          {Array.from({ length: d.total }, (_, i) => <span key={i} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">{(i + 1) % 10 === 0 || i === 0 ? i + 1 : ""}</span>)}
        </div>
      </div>
      <ul className="flex flex-wrap gap-2 text-meta">
        <li className="badge border border-line font-normal"><span className="mr-1 inline-block h-2 w-2 bg-[var(--line-strong)]" />{t("history.arcade.fq.startup", { n: d.start - 1 })}</li>
        {d.hits.map(([from, to, damage], i) => (
          <li key={from} className="badge border border-line font-normal">
            <span className="mr-1 inline-block h-2 w-2" style={{ background: hitColor(i) }} />
            {t(from === to ? "history.arcade.fq.hit1" : "history.arcade.fq.hit", { i: i + 1, a: from, b: to, d: damage })}
          </li>
        ))}
        <li className="badge border border-line font-normal"><span className="mr-1 inline-block h-2 w-2 bg-[#3d4170]" />{t("history.arcade.fq.free", { n: d.total + 1 })}</li>
        {/* Ultimate's aerials: the landing lag, which the strip leaves out. */}
        {landing !== null && <li className="badge border border-line font-normal">{t("history.arcade.fq.landing", { n: landing })}</li>}
      </ul>
    </div>
  );
}

/**
 * Does it kill?: the hit on its stage. Before answering: the blast lines, the stage, both characters and the
 * percent. After: the launch is drawn along its real path with the character riding it, and a KO flash where it
 * crosses the line.
 */
function KillStage({ q, answered, dialLabel }: { q: KillView; answered: boolean; dialLabel: string }) {
  const s = q.stage;
  // Ultimate's fighters painted from the game with Detailed on (round 1401, useUltPose): the attacker on the frame its
  // kill move hits, the victim standing and then in the game's launch pose; drawn bigger than the stage's scale, as the
  // icons are, so they read. The stock icons otherwise.
  const ult = q.game === "ultimate";
  const aPose = useUltPose(q.attacker, q.move, ult);
  const wPose = useUltPose(q.victim, "Wait", ult);
  const fPose = useUltPose(q.victim, "Fly", ult);
  const stickX = q.stickAngle === null ? 0 : Math.cos((q.stickAngle * Math.PI) / 180);
  const stickY = q.stickAngle === null ? 0 : -Math.sin((q.stickAngle * Math.PI) / 180);
  const pts = q.flight.points.map(([x, y]) => [x, -y] as const);
  const path = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
  const [ex, ey] = pts.at(-1)!;
  const size = Math.max(24, (s.right - s.left) / 14);
  const secs = Math.min(2.2, Math.max(0.8, q.flight.frames / 60));
  const victim = icon(q.victim, q.game);
  const attacker = icon(q.attacker, q.game);
  const hitFx = useHitFx(ult);
  return (
    <svg viewBox={`${s.left - 14} ${-s.top - 14} ${s.right - s.left + 28} ${s.top - s.bottom + 28}`} className="arcade-pop card h-56 w-full sm:h-72" role="img" aria-label={s.name}>
      <rect x={s.left} y={-s.top} width={s.right - s.left} height={s.top - s.bottom} fill="rgb(255 90 79 / 0.04)" stroke="#ff5a4f" strokeWidth={2} strokeDasharray="8 6" />
      <path d={`M${-s.edge} 0H${s.edge}L${s.edge - 16} 26H${-s.edge + 16}Z`} fill="rgb(190 200 255 / 0.22)" />
      <rect x={-s.edge} y={0} width={s.edge * 2} height={3} fill="rgb(190 200 255 / 0.8)" />
      <text x={s.left + 8} y={-s.top + 22} fontSize={16} fontWeight={700} fill="rgb(190 200 255 / 0.75)">{s.name}</text>
      {/* The attacker, beside the victim. */}
      {aPose ? (
        <PoseImage pose={aPose} at={size / 8} x={-size * 1.6} y={0} flip={q.move === "bair"} />
      ) : attacker ? (
        <image href={attacker} x={-size * 1.6} y={-size} width={size} height={size} />
      ) : (
        <circle cx={-size} cy={-size / 2} r={size / 2.4} fill="#ff6b5e" />
      )}
      {answered ? (
        <>
          {q.hard && <path d={`M${q.noDi.points.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join("L")}`} fill="none" stroke="rgb(255 255 255 / 0.45)" strokeWidth={2} strokeDasharray="6 7" />}
          <path d={path} pathLength={1} className="arcade-draw" style={{ animationDuration: `${secs}s` }} fill="none" stroke={q.kills ? "#ff5a4f" : "#ffd447"} strokeWidth={3.5} strokeLinecap="round" />
          {/* Ultimate's own hit burst on the victim as the launch starts (round 1440, as DI survival plays it): halfway
              up the standing pose. */}
          {hitFx && <FxStrip fx={hitFx} at={size / 8} x={pts[0][0]} y={pts[0][1] - (wPose ? (wPose.footY * size) / 16 : size / 2)} />}
          <g>
            {fPose ? (
              <PoseImage pose={fPose} at={size / 8} x={0} y={0} flip={ex > 0} middle />
            ) : victim ? (
              <image href={victim} x={-size / 2} y={-size / 2} width={size} height={size} />
            ) : (
              <circle r={size / 2.4} fill="#ffd447" />
            )}
            <animateMotion dur={`${secs}s`} fill="freeze" path={path} calcMode="linear" />
          </g>
          {/* The stick, where it is held for the best DI: after every answer, in both modes (round 964, Matthew:
              "include the stick showing the best DI every time"). In the middle when holding nothing is best. */}
          <g transform={`translate(${s.right - size * 1.9} ${-s.top + size * 1.9})`}>
            <g className="arcade-ko">
              <circle r={size * 1.2} fill="rgb(10 8 40 / 0.7)" stroke="rgb(190 200 255 / 0.6)" strokeWidth={2} />
              <line x1={0} y1={0} x2={stickX * size * 1.05} y2={stickY * size * 1.05} stroke="#ffd447" strokeWidth={5} strokeLinecap="round" />
              <circle cx={stickX * size * 1.05} cy={stickY * size * 1.05} r={size * 0.32} fill="#ffd447" />
              <text y={size * 1.95} fontSize={14} fontWeight={700} textAnchor="middle" fill="rgb(190 200 255 / 0.85)">{dialLabel}</text>
            </g>
          </g>
          {q.kills && (
            <g className="arcade-ko" style={{ animationDelay: `${secs}s` }}>
              <circle cx={ex} cy={ey} r={size} fill="none" stroke="#ff5a4f" strokeWidth={5} />
              <text x={Math.max(s.left + 40, Math.min(s.right - 40, ex))} y={Math.max(-s.top + 46, Math.min(-s.bottom - 16, ey + size * 1.9))} fontSize={34} fontWeight={900} fontStyle="italic" textAnchor="middle" fill="#ff5a4f">KO!</text>
            </g>
          )}
        </>
      ) : (
        <>
          {wPose ? (
            <PoseImage pose={wPose} at={size / 8} x={0} y={0} flip />
          ) : victim ? (
            <image href={victim} x={-size / 2} y={-size} width={size} height={size} className="arcade-bob" />
          ) : (
            <circle cx={0} cy={-size / 2} r={size / 2.4} fill="#ffd447" />
          )}
          <text x={0} y={wPose ? -(wPose.footY * size) / 8 - 8 : -size * 1.35} fontSize={30} fontWeight={900} fontStyle="italic" textAnchor="middle" fill="#ffd447" stroke="#12102e" strokeWidth={5} paintOrder="stroke">{q.percent}%</text>
        </>
      )}
    </svg>
  );
}

/** Ultimate's hit burst (public/outlines/ultimate/fx/hit, tools/ultimate-files/sparks.py) for Does it kill?, with
 *  Detailed on; null otherwise or while it loads. */
function useHitFx(on: boolean): Fx | null {
  const [detail] = useStoredState(FIGHTER_DETAIL_KEY, "");
  const [fx, setFx] = useState<Fx | null>(null);
  const wanted = on && detail === "1";
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    loadFx("hit").then((f) => live && setFx(f));
    return () => {
      live = false;
    };
  }, [wanted]);
  return wanted ? fx : null;
}

/** An effect strip played once at 60 frames a second, centered on x, y, `at` drawing units a game unit: each frame's
 *  picture, then its light layer added on top (as drawFx does on a canvas). */
function FxStrip({ fx, at, x, y }: { fx: Fx; at: number; x: number; y: number }) {
  const size = 2 * fx.half;
  const k = at / fx.px; // drawing units a strip pixel
  const style = { "--fx-dur": `${fx.frames / 60}s`, "--fx-frames": fx.frames, "--fx-end": `${-fx.frames * size}px` } as CSSProperties;
  const id = `fx-clip-${Math.round(x)}-${Math.round(y)}`;
  return (
    <g transform={`translate(${x} ${y}) scale(${k}) translate(${-fx.half} ${-fx.half})`} pointerEvents="none">
      <clipPath id={id}>
        <rect width={size} height={size} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <g className="arcade-fx-strip" style={style}>
          <image href={fx.img.src} width={fx.frames * size} height={2 * size} />
        </g>
        <g className="arcade-fx-strip" style={{ ...style, mixBlendMode: "screen" }}>
          <image href={fx.img.src} y={-size} width={fx.frames * size} height={2 * size} />
        </g>
      </g>
    </g>
  );
}

/** A painted pose (useUltPose) in the drawing: its feet at x, y (or its middle there), `at` drawing units a game
 *  unit, turned to face left when `flip` (the pictures face right). */
function PoseImage({ pose, at, x, y, flip = false, middle = false }: { pose: UltPose; at: number; x: number; y: number; flip?: boolean; middle?: boolean }) {
  const left = middle ? -pose.w / 2 : -pose.footX;
  const top = middle ? -pose.h / 2 : -pose.footY;
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <image href={pose.url} x={left * at} y={top * at} width={pose.w * at} height={pose.h * at} />
    </g>
  );
}

/**
 * The daily gauntlet's question `i` on a day (round 1362): each from its own seed, so the same for everyone and the
 * same again after a reload part way through.
 */
async function gauntletQuestion(day: number, i: number): Promise<Question> {
  const rand = seededStream(day * 7919 + i * 104729 + 17);
  const what = GAUNTLET[i] ?? "frames";
  if (what === "frames" || what === "move" || what === "kill") return MAKE[what](false, rand);
  const f = await import("@/lib/ultimateFrames");
  return what === "ultFrames" ? { kind: "frames", q: f.newUltDuel(rand), game: "ultimate" } : { kind: "shield", q: f.newShieldDuel(rand) };
}

export default function FrameQuiz({ kind, gauntlet = false }: { kind: QuizKind; gauntlet?: boolean }) {
  const total = gauntlet ? GAUNTLET.length : QUIZ_LENGTH;
  const grid = useRef<HTMLDivElement>(null);
  const said = useId();
  const t = useT();
  const [question, setQuestion] = useState<Question | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [answersState, setAnswersState] = useState<boolean[]>([]);
  // The daily gauntlet (round 1362): today's answers are kept in the browser as they are given, so a day is played once
  // (a reload goes on from the next question); and a streak of days played.
  const search = useSyncExternalStore(noChange, () => window.location.search, () => "");
  const today = useSyncExternalStore(noChange, () => dayNumber(Date.now()), () => 0);
  // The day this run was started on (0: none yet), so a run open when the day changes finishes on its own day.
  const [startedDay, setStartedDay] = useState(0);
  const [, lookAgain] = useReducer((n: number) => n + 1, 0); // draws again, which reads the day again
  // round 1364: an earlier day ("?day=7") can be played too; it is not saved and doesn't count for the streak.
  const run = runDay(search, startedDay, today);
  const archived = gauntlet ? run.archived : 0;
  const day = gauntlet ? run.day : today;
  const kept = gauntlet && !archived;
  const [savedStored, setSaved] = useStoredState("arcade.gauntlet", "");
  const [statsStored, setStatsStored] = useStoredState("arcade.gauntlet.stats", "");
  const savedToday = useMemo(() => savedRun(savedStored, day), [savedStored, day]);
  const answers = kept ? savedToday : answersState;
  const setAnswers = (list: boolean[]) => (kept ? setSaved(JSON.stringify({ day, answers: list })) : setAnswersState(list));
  // Challenge a friend (round 1360, lib/arcadeChallenge.ts): every round is dealt from a seed, and a link with "?c="
  // deals its round with its game and mode, whatever this browser has set, until that round has been played.
  const linked = useMemo(() => readChallenge(search, QUIZ_LENGTH), [search]);
  const [chal, setChal] = useState<"pending" | "playing" | "done">("pending");
  const forced = !gauntlet && linked && chal !== "done" && (kind !== "shield" || linked.game === "ultimate") ? linked : null;
  const [seed, setSeed] = useState(0);
  const rand = useRef<() => number>(Math.random);
  // Does it kill? has a hard mode, with a best score of its own.
  const [hardStored, setHardStored] = useStoredState("arcade.fq.kill.hard", "");
  const hard = kind === "kill" && (forced ? forced.hard : hardStored === "1");
  const [hitsStored, setHitsStored] = useStoredState("arcade.fq.move.hits", "");
  // ... and each can be asked about Ultimate (Does it kill? since round 963, the other two since 968), with best scores
  // of their own. Which is safer on shield? is only Ultimate's.
  const choosesGame = kind !== "shield";
  const [gameStored, setGameStored] = useStoredState(`arcade.fq.${kind}.game`, "melee");
  const gameSet = forced ? forced.game : gameStored;
  const ultimate = !choosesGame || gameSet === "ultimate";
  // ... and about Project+ (Does it kill? since round 1191, the other two since 1193).
  const pplus = choosesGame && gameSet === "pplus";
  const game = ultimate ? "ultimate" : pplus ? "pplus" : "melee";
  // Only Melee has the moves' hitboxes from the game.
  // Project+ too (round 1196, Matthew: "Hitboxes only for p+"), now that its moves have pictures (round 1194).
  const hitsOnly = kind === "move" && !ultimate && (forced ? forced.hits : hitsStored === "1");
  const [answeredNow, setAnsweredNow] = useState(false); // on this visit
  const [loading, setLoading] = useState(false);
  // round 1351: endless, no question limit and three misses end the run; a best of its own (a count, not out of ten).
  const [endlessStored, setEndlessStored] = useStoredState(`arcade.fq.${kind}.endless`, "");
  const endless = !gauntlet && !forced && endlessStored === "1";
  // ... and what was got wrong, to read back on the end card.
  const [missed, setMissed] = useState<{ q: string; lines: { right?: boolean; text: string }[] }[]>([]);
  const lives = ENDLESS_LIVES - answers.filter((a) => !a).length;
  const done = endless ? lives <= 0 : answers.length >= total;
  const [bestStored, setBest] = useStoredState(`arcade.fq.${kind}${ultimate && choosesGame ? ".ult" : pplus ? ".pp" : ""}${hard ? ".hard" : ""}${hitsOnly ? ".hits" : ""}${endless ? ".endless" : ""}.best`, "0");
  const best = Number(bestStored) || 0;
  const mv = (m: MoveKey) => t(MOVE[m]);
  const named = (c: MoveChar | string, m: MoveKey, game: GameKey = "melee") => t("history.arcade.fq.of", { char: who(c, game), move: mv(m) });
  // Ultimate's maths and data (tens of KB) are only fetched when an Ultimate round is played.
  const make = async (): Promise<Question> => {
    if (!ultimate && !pplus && choosesGame) return MAKE[kind as Exclude<QuizKind, "shield">](hard, rand.current);
    setLoading(true);
    try {
      if (pplus && kind === "kill") {
        const { newPplusKillQuestion } = await import("@/lib/pplusKill");
        return { kind: "kill", q: newPplusKillQuestion(rand.current, hard) };
      }
      if (pplus) {
        const f = await import("@/lib/pplusFrames");
        return kind === "frames" ? { kind: "frames", q: f.newPplusDuel(rand.current), game: "pplus" } : { kind: "move", q: f.newPplusMoveGuess(rand.current), game: "pplus" };
      }
      if (kind === "kill") {
        const { newUltKillQuestion } = await import("@/lib/ultimateKill");
        return { kind: "kill", q: newUltKillQuestion(rand.current, hard) };
      }
      const f = await import("@/lib/ultimateFrames");
      if (kind === "frames") return { kind: "frames", q: f.newUltDuel(rand.current), game: "ultimate" };
      if (kind === "move") return { kind: "move", q: f.newUltMoveGuess(rand.current), game: "ultimate" };
      return { kind: "shield", q: f.newShieldDuel(rand.current) };
    } finally {
      setLoading(false);
    }
  };

  // Round 1350: nothing asked twice in a round.
  const asked = useRef(new Set<string>());
  const draw = async (i = 0, on = day) => {
    if (gauntlet) {
      setLoading(true);
      try {
        return await gauntletQuestion(on, i);
      } finally {
        setLoading(false);
      }
    }
    let q = await make();
    for (let i = 0; i < REDRAWS && askedBefore(asked.current, questionKey(q)); i++) q = await make();
    return q;
  };
  /** Asks a question once its data is here: until then, and if it can't be had, the screen stays as it is. */
  const show = async (from: () => Promise<Question>, begin?: () => void) => {
    let q: Question;
    try {
      q = await from();
    } catch {
      showToast(t("common.offline"));
      return;
    }
    begin?.();
    setPicked(null);
    setQuestion(q);
  };
  const start = async () => {
    if (gauntlet) {
      if (!day) return;
      // The day it is now: a page left open overnight still had yesterday's.
      const now = archived || dayNumber(Date.now());
      const at = kept ? savedRun(savedStored, now).length : answers.length;
      if (at < total) await show(() => draw(at, now), () => setStartedDay(archived ? 0 : now));
      return;
    }
    // After a challenge round: back to the ordinary title card, with this browser's own game and mode.
    if (forced && chal === "playing") {
      setChal("done");
      setAnswers([]);
      setMissed([]);
      return;
    }
    const s = forced ? forced.seed : newSeed();
    rand.current = seededStream(s);
    asked.current.clear();
    await show(draw, () => {
      if (forced) setChal("playing");
      setSeed(s);
      setAnswers([]);
      setMissed([]);
    });
  };
  const next = async () => {
    if (done) {
      setPicked(null);
      setQuestion(null);
    } else await show(() => draw(answers.length));
  };
  // Looking at the page again with no question open: a run that's over gives way to the new day's.
  usePageShown(() => {
    if (!question) setStartedDay(0);
  });
  useEffect(() => {
    if (question) return;
    const look = () => {
      if (document.visibilityState !== "visible") return;
      setStartedDay(0);
      lookAgain();
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [question]);

  const look = gauntlet ? GAUNTLET_LOOK : QUIZ_LOOK[kind];
  const stats = readStats(statsStored);
  const note = t(NOTE[kind][game] ?? NOTE[kind].melee);

  // Not started, or a round just ended: the quiz's title card.
  if (!question) {
    const over = done;
    const score = answers.filter(Boolean).length;
    const rank = setsRank(score, total);
    return (
      <div className="arcade-pop arcade-start relative" style={{ "--tile": look.flat ?? look.color } as React.CSSProperties}>
        {over && (endless ? score >= total : rank === "perfect" || rank === "top8") && <Confetti />}
        <div className="arcade-start-art">
          {look.art}
          <h1 className="arcade-start-title">{t(look.title)}</h1>
        </div>
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          {over ? (
            <div className="flex flex-wrap items-end justify-between gap-3" role="status">
              <div>
                {/* The gauntlet's end has no Play again to take the focus. */}
                <Land as="p" on={gauntlet && answeredNow} scroll={false} className="text-5xl font-black italic tabular-nums leading-none"><span className="arcade-bump">{score}</span>{!endless && <span className="text-2xl text-muted">/{total}</span>}</Land>
                {!gauntlet && <p className="mt-1 text-lg font-bold">{endless ? t("history.arcade.fq.endless") : t(RANK[rank])}</p>}
              </div>
              {!endless && <Pips results={answers} total={total} />}
            </div>
          ) : (
            <p className="text-lg font-bold">{gauntlet && day > 0 ? `${t("history.arcade.daily")} #${day} · ` : ""}{t(look.line)}</p>
          )}
          {forced && <p className="text-sm font-semibold">{over ? t(score > forced.score ? "history.arcade.ch.won" : score === forced.score ? "history.arcade.ch.tied" : "history.arcade.ch.lost", { n: forced.score, total: total }) : t("history.arcade.ch.intro", { n: forced.score, total: total })}</p>}
          {archived > 0 && <p className="text-sm text-muted">{t("history.arcade.gauntlet.archive")}</p>}
          {gauntlet && over && (
            <div className="flex flex-col gap-1 text-sm">
              {kept && stats.streak > 0 && stats.last === day && <p className="font-semibold"><Icon name="flame" filled /> {t("history.arcade.streak", { n: stats.streak })} <span className="font-normal text-muted">· {t("history.arcade.streakBest", { n: stats.best })}</span></p>}
              {kept && <p>{t("history.arcade.gauntlet.done")}</p>}
              {kept && <NextPuzzle />}
              <ArcadeBoard game="gauntlet" day={day} total={total} mine={kept ? score : null} />
              <p className="flex flex-wrap gap-x-4 font-semibold">
                {/* Plain links: a full load, so the page reads the new day. */}
                {day > 1 && <a href={`/arcade/gauntlet?day=${day - 1}`} className="text-brand"><Icon name="arrowLeft" /> {t("history.arcade.gauntlet.prev", { n: day - 1 })}</a>}
                {archived > 0 && <a href="/arcade/gauntlet" className="text-brand">{t("history.arcade.gauntlet.today")} <Icon name="arrowRight" /></a>}
              </p>
            </div>
          )}
          {!forced && !gauntlet && (
            <div className="flex flex-wrap items-center gap-3">
              {choosesGame && (
                <div className="arcade-seg" role="group" aria-label={t("history.arcade.fq.gameLabel")}>
                  {(["melee", "pplus", "ultimate"] as const).map((g) => (
                    <button key={g} type="button" onClick={() => { setGameStored(g); setAnswers([]); }} aria-pressed={g === game}>{GAMES[g].short}</button>
                  ))}
                </div>
              )}
              {kind === "kill" && (
                <button type="button" className="arcade-toggle" aria-pressed={hard} onClick={() => { setHardStored(hard ? "" : "1"); setAnswers([]); }} title={t("history.arcade.fq.kill.hardHow")}>
                  <span aria-hidden="true" className="arcade-toggle-dot" />
                  {t("history.arcade.fq.kill.hard")}
                </button>
              )}
              {kind === "move" && !ultimate && (
                <button type="button" className="arcade-toggle" aria-pressed={hitsOnly} onClick={() => { setHitsStored(hitsOnly ? "" : "1"); setAnswers([]); }} title={t("history.arcade.fq.move.hitsHow")}>
                  <span aria-hidden="true" className="arcade-toggle-dot" />
                  {t("history.arcade.fq.move.hits")}
                </button>
              )}
              <button type="button" className="arcade-toggle" aria-pressed={endless} onClick={() => { setEndlessStored(endless ? "" : "1"); setAnswers([]); }} title={t("history.arcade.fq.endlessHow")}>
                <span aria-hidden="true" className="arcade-toggle-dot" />
                {t("history.arcade.fq.endless")}
              </button>
            </div>
          )}
          {endless && !over && <p className="-mt-2 text-sm text-muted">{t("history.arcade.fq.endlessHow")}</p>}
          {hitsOnly && <p className="-mt-2 text-sm text-muted">{t("history.arcade.fq.move.hitsHow")}</p>}
          {hard && <p className="-mt-2 text-sm text-muted">{t("history.arcade.fq.kill.hardHow")}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {gauntlet && over && <OtherDaily here="gauntlet" day={today} />}
            {!(gauntlet && over) && <button type="button" onClick={start} disabled={loading || (gauntlet && !day)} autoFocus={over} className="arcade-promo-btn arcade-start-play">{t(over ? "history.arcade.hl.again" : "history.arcade.fq.play")} <Icon name="arrowRight" /></button>}
            {!gauntlet && best > 0 && <span className="arcade-start-best"><Icon name="star" filled /> {endless ? t("history.arcade.hl.best", { n: best }) : t("history.arcade.sets.best", { n: best, total: total })}</span>}
            {over && (
              <button
                type="button"
              onClick={() => shareResult(`${t(look.title)}${gauntlet ? ` #${day}` : ""}${hard ? ` (${t("history.arcade.fq.kill.hard")})` : ""}${hitsOnly ? ` (${t("history.arcade.fq.move.hits")})` : ""}\n${endless ? `${t("history.arcade.fq.endless")}: ${score}` : setsShare(answers)}\nhttps://smashy.gg/arcade/${gauntlet ? "gauntlet" : kind}`, t("ui.copied"), t("ui.shareFailed"))}
                className="btn btn-md btn-outline"
              >
                {t("history.arcade.share")}
              </button>
            )}
            {over && !endless && !gauntlet && (
              <button
                type="button"
              onClick={() => {
                const code = challengeCode({ game, hard, hits: hitsOnly, seed, score });
                void shareResult(`${t("history.arcade.ch.text", { title: t(look.title), n: score, total: total })}\nhttps://smashy.gg/arcade/${kind}?c=${code}`, t("history.arcade.ch.copied"), t("ui.shareFailed"));
              }}
                className="btn btn-md btn-outline"
              >
                {t("history.arcade.ch.send")}
              </button>
            )}
            {over && !gauntlet && <NextGame after={`/arcade/${kind}`} />}
          </div>
          {over && missed.length > 0 && (
            <details className="arcade-start-how" open={missed.length <= 3}>
              <summary>{t("history.arcade.fq.missed")}</summary>
              <ul className="mt-2 flex flex-col gap-2 text-sm">
                {missed.map((m, i) => (
                  <li key={i}>
                    <p className="font-semibold">{m.q}</p>
                    {m.lines.map((l) => <p key={l.text} className="text-muted">{l.right !== undefined && <><Icon name={l.right ? "check" : "close"} /> </>}{l.text}</p>)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <details className="arcade-start-how">
            <summary>{t("history.arcade.fq.howTo")}</summary>
            <p className="mt-2 text-sm">{gauntlet ? t("history.arcade.gauntlet.how") : t(`history.arcade.fq.${kind}.how`)}</p>
            {!gauntlet && <p className="mt-2 text-meta text-muted">{note}</p>}
          </details>
        </div>
      </div>
    );
  }

  // The question, worded.
  let prompt = "";
  let options: { key: string; label: string; sub?: string; icon?: string | null }[] = [];
  let answer = "";
  let explain = "";
  let extra: React.ReactNode = null;
  let overTop = "";
  let replay: React.ReactNode = null;
  if (question.kind === "frames") {
    const { q, game } = question;
    prompt = t("history.arcade.fq.frames.sooner");
    options = [
      { key: "a", label: named(q.a.char, q.a.move, game), sub: t("history.arcade.fq.frame", { n: q.a.data.start }), icon: icon(q.a.char, game) },
      { key: "b", label: named(q.b.char, q.b.move, game), sub: t("history.arcade.fq.frame", { n: q.b.data.start }), icon: icon(q.b.char, game) },
    ];
    answer = q.answer;
    // Project+ too (round 1194), where both characters have a picture file (a copy made without the files has none).
    if (game === "melee" || (game === "pplus" && [q.a, q.b].every((m) => hasGameFile(`pplus/moves/${m.char}.json`)))) replay = <MoveReplay moves={[q.a, q.b].map((m) => ({ who: m.char, move: m.move, data: m.data as MoveData, label: named(m.char, m.move, game), game }))} />;
  } else if (question.kind === "move") {
    const { q, game } = question;
    // A Project+ fighter without a picture file (a copy made without the files) is asked by the frame strip instead.
    const hitsQ = hitsOnly && (game === "melee" || (game === "pplus" && hasGameFile(`pplus/moves/${q.char}.json`)));
    prompt = t(hitsQ ? "history.arcade.fq.move.qHits" : "history.arcade.fq.move.q", { char: who(q.char, game) });
    extra = <FrameStrip d={q.data} landing={(q.data as Partial<UltMoveData>).landing ?? null} />;
    // Hitboxes only: they are the question; the strip is part of the answer.
    if (hitsQ && !picked) extra = <MoveReplay hitsOnly moves={[{ who: q.char, move: q.answer, data: q.data as MoveData, game: game === "pplus" ? "pplus" : "melee" }]} />;
    options = q.options.map((m) => ({ key: m, label: mv(m) }));
    answer = q.answer;
    explain = t("history.arcade.fq.move.why", { move: named(q.char, q.answer, game) });
    if (game === "melee" || (game === "pplus" && hasGameFile(`pplus/moves/${q.char}.json`))) replay = <MoveReplay moves={[{ who: q.char, move: q.answer, data: q.data as MoveData, label: named(q.char, q.answer, game), game }]} />;
  } else if (question.kind === "shield") {
    const { q } = question;
    const on = (n: number) => t("history.arcade.fq.shield.on", { n: n > 0 ? `+${n}` : String(n) });
    prompt = t("history.arcade.fq.shield.q");
    options = [
      { key: "a", label: named(q.a.char, q.a.move, "ultimate"), sub: on(q.a.data.shield!), icon: icon(q.a.char, "ultimate") },
      { key: "b", label: named(q.b.char, q.b.move, "ultimate"), sub: on(q.b.data.shield!), icon: icon(q.b.char, "ultimate") },
    ];
    answer = q.answer;
    explain = t("history.arcade.fq.shield.why", { n: Math.abs(q.a.data.shield! - q.b.data.shield!) });
  } else {
    const { q } = question;
    prompt = t(q.hard ? "history.arcade.fq.kill.qHard" : "history.arcade.fq.kill.q", { hit: named(q.attacker, q.move, q.game), victim: who(q.victim, q.game), n: q.percent });
    extra = q.game === "melee" && q.stageKey ? <KillScene q={q} answered={picked !== null} dialLabel={t("history.arcade.fq.kill.bestDi")} /> : (
        <>
          <KillStage q={q} answered={picked !== null} dialLabel={t("history.arcade.fq.kill.bestDi")} />
          {q.game === "ultimate" && (
            <>
              <DetailSwitch />
              <p className="text-meta text-muted">{t("history.arcade.fq.kill.looksUlt")}</p>
            </>
          )}
        </>
      );
    options = [{ key: "yes", label: t("history.arcade.fq.kill.yes") }, { key: "no", label: t("history.arcade.fq.kill.no") }];
    answer = q.kills ? "yes" : "no";
    // On hard: when it kills whatever is held there is no direction to name; when they live, the one that saved them.
    // Over the top line and alive: say why, or it looks like a mistake.
    if (passedTopAlive(q.flight, q.stage)) overTop = t(q.game === "ultimate" ? "history.arcade.fq.kill.overTopUlt" : q.game === "pplus" ? "history.arcade.fq.kill.overTopPplus" : "history.arcade.fq.kill.overTop", { who: who(q.victim, q.game) });
    explain = !q.hard ? `${t("history.arcade.fq.kill.why", { n: q.killsFrom })} ${t("history.arcade.fq.kill.whyDi", { n: q.diFrom })}` : q.kills ? t("history.arcade.fq.kill.whyHardDead", { n: q.killsFrom, m: q.noDiFrom }) : q.stickAngle === null ? t("history.arcade.fq.kill.whyHardNone", { n: q.killsFrom }) : t("history.arcade.fq.kill.whyHard", { n: q.killsFrom, m: q.noDiFrom });
  }
  const pick = (key: string) => {
    if (picked) return;
    if (key === answer) hitSpark(grid.current?.querySelectorAll("button")[options.findIndex((o) => o.key === key)]);
    const next = [...answers, key === answer];
    setAnsweredNow(true);
    setPicked(key);
    setAnswers(next);
    const score = next.filter(Boolean).length;
    if (!gauntlet && (endless || next.length >= total) && score > best) setBest(String(score));
    if (kept && next.length >= total) setStatsStored(JSON.stringify(addResult(stats, day, true)));
    if (key !== answer) {
      const line = (right: boolean, o?: (typeof options)[number]) => o && { right, text: `${o.label}${o.sub ? ` (${o.sub})` : ""}` };
      setMissed((list) => [...list, { q: prompt, lines: [line(true, options.find((o) => o.key === answer)), line(false, options.find((o) => o.key === key)), explain ? { text: explain } : undefined].filter((l) => l !== undefined) }]);
    }
  };
  const right = picked === answer;
  const moveIcon = question.kind === "move" ? icon(question.q.char, question.game) : null;

  return (
    <div className="arcade-quiz flex flex-col gap-4" style={{ "--tile": look.flat ?? look.color } as React.CSSProperties}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="arcade-game-title">{t(look.title)}</h1>
          <p className="text-meta font-semibold text-muted">{endless ? t("history.arcade.fq.progressOpen", { n: answers.length + (picked ? 0 : 1) }) : t("history.arcade.fq.progress", { n: answers.length + (picked ? 0 : 1), total: total })}</p>
        </div>
        {endless ? <p className="text-sm font-bold tabular-nums"><Icon name="star" filled /> {answers.filter(Boolean).length} · {t("history.arcade.tech.lives", { n: Math.max(0, lives) })}</p> : <Pips results={answers} total={total} />}
      </div>
      <div key={answers.length - (picked ? 1 : 0)} className="flex flex-col gap-4">
        <Land as="h2" className="arcade-pop flex items-center gap-2 text-lg font-bold">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small stock icon */}
          {moveIcon && <img src={moveIcon} alt="" width={28} height={28} className="h-7 w-7 object-contain" />}
          {prompt}
        </Land>
        {extra}
        {/* Two a row on a phone too (round 980), so all the answers fit on the screen. */}
        <div ref={grid} className="grid grid-cols-2 gap-2 sm:gap-3">
          {!picked && <AnswerKeys keys={options.map((o) => o.key)} pick={pick} />}
          {options.map((o, i) => {
            const state = !picked ? "" : o.key === answer ? "arcade-right" : o.key === picked ? "arcade-wrong" : "";
            return (
              <button key={o.key} type="button" onClick={() => pick(o.key)} disabled={picked !== null} className={`arcade-side arcade-pop card arcade-answer flex min-h-20 flex-col items-center justify-center gap-1.5 p-3 text-center sm:min-h-28 sm:gap-2 sm:p-4 ${state}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a small stock icon */}
                {o.icon && <img src={o.icon} alt="" width={48} height={48} className="h-12 w-12 object-contain" />}
                <span className="text-base font-black italic leading-tight sm:text-lg">{o.label}</span>
                {/* The numbers only show once answered: knowing them is the game. */}
                {o.sub && picked && <span className="arcade-bump text-sm font-semibold">{o.sub}</span>}
                {!picked && <KeyNum n={i + 1} />}
              </button>
            );
          })}
        </div>
      </div>
      {picked && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p id={said} className="text-sm font-semibold">{right ? t("history.arcade.hl.right") : t("history.arcade.sets.wrong")} {explain}</p>
          {overTop && <p className="basis-full text-sm text-muted">{overTop}</p>}
          {replay && <div className="basis-full">{replay}</div>}
          <button type="button" onClick={next} disabled={loading} autoFocus aria-describedby={said} className="btn btn-md btn-inverse">{t(done ? "history.arcade.sets.results" : "history.arcade.hl.next")}</button>
        </Reveal>
      )}
      {!gauntlet && (
        <details className="arcade-start-how">
          <summary>{t("history.arcade.fq.about")}</summary>
          <p className="mt-2 text-meta text-muted">{note}</p>
        </details>
      )}
    </div>
  );
}
