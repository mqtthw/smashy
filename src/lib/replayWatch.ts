// Reading one Slippi replay for the replay player (round 1040), in the browser with the Slippi project's own library
// (as slippiRead.ts does for the stats): for each character on each frame, where they are, which way they face, what
// they're doing (action state, and how far into it), their damage, stocks and shield. Singles, doubles, and the Ice
// Climbers' Nana (a "follower") alike; items and projectiles as points. Nothing is uploaded.
// Round 1043 (review and clips): each player's controller on each frame (stick, C-stick, trigger, buttons), the
// game's punishes and lost stocks for the timeline, and the clock as a number, so a clip can carry it.
import { stadiumCycles, type StadiumCycle } from "./stadiumForms";
import { isFlying, quakeSize } from "./screenQuake";

/** Slippi's stage numbers for the stages the player draws, to the site's stage keys (lib/stageShapes.data.ts). */
export const WATCH_STAGES: Record<number, string> = { 2: "fountain", 3: "stadium", 8: "yoshis", 28: "dreamland", 31: "battlefield", 32: "fd" };

/** One character's track: a value per frame (frame 0 = the replay's first frame). `kind`: internal character number. */
export type Track = {
  port: number;
  name: string;
  code: string | null;
  follower: boolean;
  team: number | null;
  /** The character picked (Slippi's external number) and costume (round 1045: the HUD's stock icons, costumes). */
  character: number;
  costume: number;
  /** Internal character number per frame (Zelda and Sheik switch). */
  kind: Uint8Array;
  x: Float32Array;
  y: Float32Array;
  facing: Int8Array;
  state: Uint16Array;
  counter: Float32Array;
  percent: Float32Array;
  stocks: Uint8Array;
  shield: Float32Array;
  /** 1 on frames the character is in the game (not yet in, or out after their last stock: 0). */
  present: Uint8Array;
  /** The controller (round 1043): stick and C-stick in hundredths (-100 to 100), the harder trigger (0 to 100), buttons (BUTTONS). */
  jx: Int8Array;
  jy: Int8Array;
  cx: Int8Array;
  cy: Int8Array;
  trig: Uint8Array;
  btn: Uint16Array;
  /** Round 1049: frames of hitlag left (the shake), the hurtbox (0 hittable, 1 invincible, 2 intangible), and the
   *  L-cancel on landing (1 done, 2 missed, 0 neither). */
  hitlag: Uint8Array;
  hurt: Uint8Array;
  lc: Uint8Array;
  /** Round 1111: the speed a hit gives (Slippi's selfInducedSpeeds attackX/Y, game units a frame), 0 when there's none.
   *  A hit's knockback is this over 0.03, which picks the game's strong hit spark (ftCommonData +0x3F0, 180). */
  launch: Float32Array;
};
/** The GameCube buttons as Slippi records them pressed (physicalButtons). */
export const BUTTONS = { dl: 0x1, dr: 0x2, dd: 0x4, du: 0x8, z: 0x10, r: 0x20, l: 0x40, a: 0x100, b: 0x200, x: 0x400, y: 0x800, start: 0x1000 } as const;
/**
 * A moment for the timeline (frame numbers here count from the replay's first frame, like the tracks): a punish (the
 * game's own "conversion": from the opening hit until the one hit gets out) or a lost stock.
 */
export type ReplayEvent =
  | { kind: "punish"; start: number; end: number; attacker: number; victim: number; damage: number; moves: number; killed: boolean; opening: string; hits?: PunishHit[] }
  | { kind: "stock"; at: number; port: number };
/** One hit of a punish (round 1147, Call the punish): the frame it landed (counting from the replay's first frame) and
 *  Slippi's move number (its MoveId: 2 jab, 13 neutral air, 53 forward throw...). */
export type PunishHit = { at: number; move: number };
/** An item or projectile on a frame: its kind (the game's item number), place, speed (round 1049: which way it's going), and
 *  charge (Samus's shot, 0 to 1). */
export type WatchItem = { type: number; x: number; y: number; vx: number; vy: number; charge: number };
export type Watch = {
  stageId: number;
  stage: string | null;
  stageName: string;
  /** Frame numbers as the replay counts them (the first is -123; 0 is when the clock starts). */
  firstFrame: number;
  frames: number;
  tracks: Track[];
  items: WatchItem[][];
  /** The clock's starting seconds for a game that counts down (8:00 is 480), or null: see clockText. */
  clockStart: number | null;
  /** Punishes and lost stocks, in order (empty for a clip). */
  events: ReplayEvent[];
  /** Fountain of Dreams' side platforms' heights each frame (round 1051, Slippi's stage events), or null. */
  fod?: { left: Float32Array; right: Float32Array } | null;
  /** Pokémon Stadium's transformations (round 1121, lib/stadiumForms.ts), in this replay's frame numbers. */
  stadium?: StadiumCycle[] | null;
  /** The screen's shakes (round 1058): [frame, size 1 small, 2 medium, 3 large], from launching hits (lib/screenQuake.ts). */
  quakes?: [number, number][];
};

/** Fountain's side platforms at the start of a match (the game's own starting heights: left 20, right 28). */
export const FOD_START = { left: 20, right: 28 };

/** The clock as the game shows it (minutes and seconds) at a frame in the replay's own count, or null without one. */
export function clockText(clockStart: number | null, frame: number): string | null {
  if (clockStart === null) return null;
  const left = Math.max(0, Math.ceil(clockStart * 60 - Math.max(0, frame)) / 60);
  const whole = Math.floor(left);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
/** The parts of a frame update the player reads (slippi-js PostFrameUpdateType). */
type Pre = { joystickX?: number; joystickY?: number; cStickX?: number; cStickY?: number; physicalButtons?: number; physicalLTrigger?: number; physicalRTrigger?: number };
type Post = { selfInducedSpeeds?: { attackX?: number; attackY?: number } | null; isAirborne?: boolean | null; miscActionState?: number | null; hitlagRemaining?: number; hurtboxCollisionState?: number; lCancelStatus?: number; internalCharacterId?: number; positionX?: number; positionY?: number; facingDirection?: number; actionStateId?: number; actionStateCounter?: number; percent?: number; stocksRemaining?: number; shieldSize?: number };
export type WatchResult = { watch: Watch } | { error: "notSlippi" | "unreadable" | "empty" };

export async function readForWatching(bytes: ArrayBuffer): Promise<WatchResult> {
  const { SlippiGame, stages } = await import("@slippi/slippi-js");
  let game;
  try {
    game = new SlippiGame(new Uint8Array(bytes));
  } catch {
    return { error: "notSlippi" };
  }
  const settings = game.getSettings();
  if (!settings) return { error: "notSlippi" };
  let frames;
  try {
    frames = game.getFrames();
  } catch {
    return { error: "unreadable" };
  }
  const numbers = Object.keys(frames).map(Number).sort((a, b) => a - b);
  if (!numbers.length) return { error: "empty" };
  const first = numbers[0];
  const count = numbers[numbers.length - 1] - first + 1;
  const meta = game.getMetadata();
  const players = settings.players.filter((p) => p.type !== 3 && p.characterId !== undefined);
  const make = (p: (typeof players)[number], follower: boolean): Track => {
    const names = meta?.players?.[p.playerIndex]?.names;
    return {
      port: p.port,
      name: p.displayName || names?.netplay || p.nametag || `Port ${p.port}`,
      code: p.connectCode || names?.code || null,
      follower,
      team: settings.isTeams ? (p.teamId ?? null) : null,
      character: p.characterId ?? 0,
      costume: p.characterColor ?? 0,
      kind: new Uint8Array(count),
      x: new Float32Array(count),
      y: new Float32Array(count),
      facing: new Int8Array(count).fill(1),
      state: new Uint16Array(count),
      counter: new Float32Array(count),
      percent: new Float32Array(count),
      stocks: new Uint8Array(count),
      shield: new Float32Array(count),
      present: new Uint8Array(count),
      jx: new Int8Array(count),
      jy: new Int8Array(count),
      cx: new Int8Array(count),
      cy: new Int8Array(count),
      trig: new Uint8Array(count),
      btn: new Uint16Array(count),
      hitlag: new Uint8Array(count),
      hurt: new Uint8Array(count),
      lc: new Uint8Array(count),
      launch: new Float32Array(count),
    };
  };
  const hundredths = (v: number | undefined) => Math.max(-100, Math.min(100, Math.round((v ?? 0) * 100)));
  const tracks: Track[] = [];
  const byIndex = new Map<string, Track>();
  for (const p of players) {
    const t = make(p, false);
    tracks.push(t);
    byIndex.set(`${p.playerIndex}`, t);
  }
  const items: WatchItem[][] = Array.from({ length: count }, () => []);
  const quakes: [number, number][] = [];
  for (const n of numbers) {
    const f = frames[n];
    const i = n - first;
    const fill = (t: Track, post: Post | undefined, pre?: Pre) => {
      if (pre) {
        t.jx[i] = hundredths(pre.joystickX);
        t.jy[i] = hundredths(pre.joystickY);
        t.cx[i] = hundredths(pre.cStickX);
        t.cy[i] = hundredths(pre.cStickY);
        t.trig[i] = Math.round(Math.max(0, Math.min(1, Math.max(pre.physicalLTrigger ?? 0, pre.physicalRTrigger ?? 0))) * 100);
        t.btn[i] = (pre.physicalButtons ?? 0) & 0xffff;
      }
      if (!post || post.positionX === undefined) return;
      t.kind[i] = post.internalCharacterId ?? 0;
      t.x[i] = post.positionX ?? 0;
      t.y[i] = post.positionY ?? 0;
      t.facing[i] = (post.facingDirection ?? 1) < 0 ? -1 : 1;
      t.state[i] = post.actionStateId ?? 0;
      t.counter[i] = post.actionStateCounter ?? 0;
      t.percent[i] = post.percent ?? 0;
      t.stocks[i] = post.stocksRemaining ?? 0;
      t.shield[i] = post.shieldSize ?? 0;
      t.hitlag[i] = Math.max(0, Math.min(255, Math.ceil(post.hitlagRemaining ?? 0)));
      t.hurt[i] = post.hurtboxCollisionState ?? 0;
      t.launch[i] = Math.hypot(post.selfInducedSpeeds?.attackX ?? 0, post.selfInducedSpeeds?.attackY ?? 0);
      // A launch that shakes the screen: the first frame of a flying hit, in the air, by its hitstun (Slippi keeps it in
      // miscActionState then).
      if (i > 0 && isFlying(t.state[i]) && !isFlying(t.state[i - 1]) && post.isAirborne) {
        const size = quakeSize(post.miscActionState ?? 0);
        if (size) quakes.push([i, size]);
      }
      t.lc[i] = post.lCancelStatus ?? 0;
      t.present[i] = 1;
    };
    for (const p of players) {
      const entry = f.players[p.playerIndex];
      if (entry) fill(byIndex.get(`${p.playerIndex}`)!, entry.post, entry.pre as Pre | undefined);
      const nana = f.followers?.[p.playerIndex];
      if (nana?.post) {
        let t = byIndex.get(`${p.playerIndex}f`);
        if (!t) {
          t = make(p, true);
          tracks.push(t);
          byIndex.set(`${p.playerIndex}f`, t);
        }
        fill(t, nana.post, nana.pre as Pre | undefined);
      }
    }
    for (const it of f.items ?? []) {
      if (it.positionX === undefined || it.positionY === undefined) continue;
      items[i].push({ type: it.typeId ?? 0, x: it.positionX, y: it.positionY, vx: it.velocityX ?? 0, vy: it.velocityY ?? 0, charge: Math.max(0, Math.min(1, (it.chargePower ?? 0) / 7)) });
    }
  }
  // Someone who has lost their last stock stays in the game's data, lying in a dead state: hide them then.
  for (const t of tracks) for (let i = 0; i < count; i++) if (t.present[i] && t.stocks[i] === 0) t.present[i] = 0;
  // The timeline's moments: the game's punishes (Slippi's conversions) and each lost stock.
  const portOf = new Map(players.map((p) => [p.playerIndex, p.port]));
  const events: ReplayEvent[] = [];
  try {
    const stats = game.getStats();
    for (const c of stats?.conversions ?? []) {
      const attacker = c.lastHitBy ?? c.moves[0]?.playerIndex;
      if (attacker === undefined || !c.moves.length) continue;
      events.push({
        kind: "punish",
        start: Math.max(0, c.startFrame - first),
        end: Math.min(count - 1, (c.endFrame ?? numbers[numbers.length - 1]) - first),
        attacker: portOf.get(attacker) ?? attacker + 1,
        victim: portOf.get(c.playerIndex) ?? c.playerIndex + 1,
        damage: Math.round((c.currentPercent ?? c.endPercent ?? 0) - c.startPercent),
        moves: c.moves.length,
        killed: c.didKill,
        opening: c.openingType,
        hits: c.moves.map((m) => ({ at: m.frame - first, move: m.moveId })),
      });
    }
  } catch {
    /* stats can fail on odd replays: the timeline just has fewer marks */
  }
  for (const t of tracks) {
    if (t.follower) continue;
    for (let i = 1; i < count; i++) if (t.stocks[i - 1] > 0 && t.stocks[i] < t.stocks[i - 1] && t.present[i - 1]) events.push({ kind: "stock", at: i, port: t.port });
  }
  events.sort((a, b) => (a.kind === "punish" ? a.start : a.at) - (b.kind === "punish" ? b.start : b.at));
  const stageId = settings.stageId ?? -1;
  // Fountain's side platforms, from the replay's stage events (Slippi 3.18 and later): each frame's heights.
  let fod: Watch["fod"] = null;
  if (stageId === 2) {
    const left = new Float32Array(count).fill(FOD_START.left);
    const right = new Float32Array(count).fill(FOD_START.right);
    let l = FOD_START.left;
    let r = FOD_START.right;
    for (const n of numbers) {
      for (const e of (frames[n] as { stageEvents?: { platform?: number; height?: number }[] }).stageEvents ?? []) {
        if (typeof e.height !== "number") continue;
        if (e.platform === 1) l = e.height;
        else if (e.platform === 0) r = e.height;
      }
      left[n - first] = l;
      right[n - first] = r;
    }
    fod = { left, right };
  }
  // Pokémon Stadium's transformations, from the same stage events (round 1121).
  let stadium: Watch["stadium"] = null;
  if (stageId === 3) {
    const evs: { frame: number; event: number; transformation: number }[] = [];
    for (const n of numbers) {
      for (const e of (frames[n] as { stageEvents?: { event?: number; transformation?: number }[] }).stageEvents ?? []) {
        if (typeof e.event === "number" && typeof e.transformation === "number") evs.push({ frame: n - first, event: e.event, transformation: e.transformation });
      }
    }
    stadium = stadiumCycles(evs);
  }
  let stageName = "Unknown stage";
  try {
    if (stageId >= 0) stageName = stages.getStageName(stageId);
  } catch {
    /* an unknown stage number */
  }
  return {
    watch: {
      stageId,
      stage: WATCH_STAGES[stageId] ?? null,
      stageName,
      firstFrame: first,
      frames: count,
      tracks,
      items,
      // A game that counts down (timerType 2 in Slippi's settings: decreasing) shows its clock; others don't.
      fod,
      stadium,
      quakes: quakes.sort((a, b) => a[0] - b[0]),
      clockStart: (settings as { timerType?: number }).timerType === 2 && settings.startingTimerSeconds ? settings.startingTimerSeconds : null,
      events,
    },
  };
}

/**
 * Where the camera looks on a frame (game units): the box round everyone on stage, with room around them, at least
 * `minW` wide and in the canvas's shape, kept inside the blast lines. Points: [x, y] of each character.
 */
export function cameraBox(points: [number, number][], aspect: number, blast: { left: number; right: number; top: number; bottom: number }, minW = 120): { cx: number; cy: number; w: number } {
  if (!points.length) return { cx: 0, cy: 20, w: Math.min(minW * 1.6, blast.right - blast.left) };
  let [l, r, b, t] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of points) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    b = Math.min(b, y);
    t = Math.max(t, y);
  }
  // Room around them: 30 units at the sides, 15 below the lowest, 35 above the highest (their own height and more).
  l -= 30;
  r += 30;
  b -= 15;
  t += 35;
  let w = Math.max(minW, r - l, (t - b) * aspect);
  w = Math.min(w, blast.right - blast.left);
  const h = w / aspect;
  let cx = (l + r) / 2;
  let cy = (b + t) / 2;
  cx = Math.max(blast.left + w / 2, Math.min(blast.right - w / 2, cx));
  cy = Math.max(blast.bottom + h / 2, Math.min(blast.top - h / 2, cy));
  return { cx, cy, w };
}
