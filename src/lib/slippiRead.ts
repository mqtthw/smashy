// Reading one Slippi replay (.slp) in the browser with the Slippi project's own library, into the
// small summary slippiStats.ts adds up. Only singles games between two people (no teams, no computer
// players) of 30 seconds or more are kept; anything else comes back with the reason it was skipped.
import { keepCombos, type ReplayGame, type ReplayPlayer } from "./slippiStats";
import { countTechMoves, SHINE_CHARACTERS } from "./slippiTech";

/** Why a replay was left out (the page shows it in the visitor's language). */
export type SkipReason = "notSlippi" | "notOneOnOne" | "computer" | "tooShort" | "tooBig" | "unreadable";
export type ReadResult = { game: ReplayGame } | { skipped: SkipReason };

const MIN_FRAMES = 30 * 60; // 30 seconds at 60 frames a second

export async function readReplay(file: string, bytes: ArrayBuffer): Promise<ReadResult> {
  const { SlippiGame, characters, stages, moves, frameToGameTimer } = await import("@slippi/slippi-js");
  let game;
  try {
    game = new SlippiGame(new Uint8Array(bytes));
  } catch {
    return { skipped: "notSlippi" };
  }
  const settings = game.getSettings();
  if (!settings) return { skipped: "notSlippi" };
  const present = settings.players.filter((p) => p.type !== 3 && p.characterId !== undefined);
  if (settings.isTeams || present.length !== 2) return { skipped: "notOneOnOne" };
  if (present.some((p) => p.type === 1)) return { skipped: "computer" };
  const stats = game.getStats();
  if (!stats || stats.playableFrameCount < MIN_FRAMES) return { skipped: "tooShort" };
  const meta = game.getMetadata();
  // The winner from the replay's own result; older replays don't record one, so then whoever took
  // every one of the other's stocks.
  let winner = game.getWinners().find((w) => w.position === 0)?.playerIndex;
  if (winner === undefined) {
    const out = present.filter((p) => p.startStocks && stats.stocks.filter((s) => s.playerIndex === p.playerIndex && s.endFrame != null).length >= p.startStocks);
    if (out.length === 1) winner = present.find((p) => p !== out[0])!.playerIndex;
  }

  // Each player's action state and hurtbox state frame by frame, for the tech moves (round 1389).
  const frames = game.getFrames();
  const last = game.getLatestFrame()?.frame ?? 0;
  const track = (index: number) => {
    const states: number[] = [];
    const hurt: (number | null)[] = [];
    for (let f = -123; f <= last; f++) {
      const post = frames[f]?.players[index]?.post;
      states.push(post?.actionStateId ?? -1);
      hurt.push(post?.hurtboxCollisionState ?? null);
    }
    return { states, hurt };
  };

  const player = (p: (typeof present)[number]): ReplayPlayer => {
    const overall = stats.overall.find((o) => o.playerIndex === p.playerIndex);
    const actions = stats.actionCounts.find((a) => a.playerIndex === p.playerIndex);
    const names = meta?.players?.[p.playerIndex]?.names;
    const r = (x: { count: number; total: number } | undefined) => ({ count: x?.count ?? 0, total: x?.total ?? 0 });
    return {
      index: p.playerIndex,
      code: p.connectCode || names?.code || null,
      name: p.displayName || names?.netplay || p.nametag || `Port ${p.port}`,
      character: characters.getCharacterShortName(p.characterId!),
      won: winner === undefined ? null : winner === p.playerIndex,
      kills: overall?.killCount ?? 0,
      damage: overall?.totalDamage ?? 0,
      openingsPerKill: r(overall?.openingsPerKill),
      damagePerOpening: r(overall?.damagePerOpening),
      neutralWins: r(overall?.neutralWinRatio),
      counterHits: r(overall?.counterHitRatio),
      inputsPerMinute: r(overall?.inputsPerMinute),
      lCancels: { success: actions?.lCancelCount.success ?? 0, fail: actions?.lCancelCount.fail ?? 0 },
      techs: { in: actions?.groundTechCount.in ?? 0, away: actions?.groundTechCount.away ?? 0, neutral: actions?.groundTechCount.neutral ?? 0, missed: actions?.groundTechCount.fail ?? 0 },
      wallTechs: { success: actions?.wallTechCount.success ?? 0, fail: actions?.wallTechCount.fail ?? 0 },
      moves: (() => {
        const { states, hurt } = track(p.playerIndex);
        return countTechMoves(states, hurt, SHINE_CHARACTERS.has(p.characterId!), actions?.wavedashCount ?? 0, actions?.wavelandCount ?? 0);
      })(),
    };
  };

  // The game clock at a frame ("06:12"), for finding a combo again in the replay. The library gives
  // hundredths too; a game without a clock (or an old replay) has none.
  const timer = (frame: number): string | null => {
    try {
      const clock = frameToGameTimer(frame, settings);
      return /^\d+:\d\d/.test(clock) ? clock.slice(0, clock.indexOf(":") + 3) : null;
    } catch {
      return null;
    }
  };

  return {
    game: {
      combos: keepCombos(stats.combos, (id) => moves.getMoveShortName(id), timer),
      file,
      startAt: meta?.startAt ?? null,
      stage: settings.stageId === undefined ? "Unknown stage" : stages.getStageName(settings.stageId),
      frames: stats.playableFrameCount,
      players: [player(present[0]), player(present[1])],
    },
  };
}
