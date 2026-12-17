// Tech check (round 1388, from a Melee player's answer to "what would help?": "something that analyzes your tourney
// sets and identifies areas to work on ... hard for neutral but for tech it makes sense"). From the replays read on
// the Replays page: the tech the replay itself counts (L-cancels, techs on knockdowns, wall techs, where techs went;
// round 1389 added wavedashes, wavelands, ledgedashes, waveshines and multishines, lib/slippiTech.ts),
// the latest day's games next to the player's earlier ones. Counts only, never a verdict: the player picks what to work
// on, and Practice turns that into a focus and a routine (lib/practiceFocus.ts).
import { dayKey } from "./practice";
import { playerKey, type ReplayGame, type ReplayPlayer } from "./slippiStats";

export type TechKey = "lcancel" | "wavedash" | "waveland" | "ledgedash" | "waveshine" | "multishine" | "tech" | "wallTech";
export type Count = { made: number; total: number };
/**
 * One counted thing: the latest day's games (`now`), the days before (`before`, when there are enough of them).
 * `rate`: made of total (L-cancels, techs, ledgedashes with invincibility left). `perGame`: how many, over games
 * (`made` is the count, `total` the games). `avgFrames`: a ledgedash's average invincibility left, now.
 */
export type TechLine = { key: TechKey; kind: "rate" | "perGame"; now: Count; before: Count | null; trouble: string; avgFrames?: number | null };
/** Where knockdowns that were teched went, in whole percents that add up to 100. */
export type TechSpread = { in: number; away: number; neutral: number; n: number };
export type TechCheck = { games: number; day: string | null; beforeGames: number; lines: TechLine[]; spread: TechSpread | null };

/** Fewest games on earlier days before they're shown next to the latest day. */
export const BEFORE_MIN = 3;
/** Fewest teched knockdowns before their spread is shown. */
export const SPREAD_MIN = 5;
/** The lines in the order shown, what kind each is, and which after-a-tournament trouble it turns into. */
const LINES: { key: TechKey; kind: "rate" | "perGame"; trouble: string }[] = [
  { key: "lcancel", kind: "rate", trouble: "tech" },
  { key: "wavedash", kind: "perGame", trouble: "tech" },
  { key: "waveland", kind: "perGame", trouble: "tech" },
  { key: "ledgedash", kind: "rate", trouble: "ledge" },
  { key: "waveshine", kind: "perGame", trouble: "shine" },
  { key: "multishine", kind: "perGame", trouble: "shine" },
  { key: "tech", kind: "rate", trouble: "teching" },
  { key: "wallTech", kind: "rate", trouble: "teching" },
];

const ZERO = () => ({
  c: Object.fromEntries(LINES.map((l) => [l.key, { made: 0, total: 0 }])) as Record<TechKey, Count>,
  ldFrames: 0,
  dir: { in: 0, away: 0, neutral: 0 },
});
type Sums = ReturnType<typeof ZERO>;

function add(s: Sums, p: ReplayPlayer) {
  const c = s.c;
  c.lcancel.made += p.lCancels.success;
  c.lcancel.total += p.lCancels.success + p.lCancels.fail;
  if (p.techs) {
    const made = p.techs.in + p.techs.away + p.techs.neutral;
    c.tech.made += made;
    c.tech.total += made + p.techs.missed;
    s.dir.in += p.techs.in;
    s.dir.away += p.techs.away;
    s.dir.neutral += p.techs.neutral;
  }
  if (p.wallTechs) {
    c.wallTech.made += p.wallTechs.success;
    c.wallTech.total += p.wallTechs.success + p.wallTechs.fail;
  }
  const m = p.moves;
  if (m) {
    for (const k of ["wavedash", "waveland"] as const) {
      c[k].made += m[k];
      c[k].total++;
    }
    c.ledgedash.made += m.ledgedashLeft;
    c.ledgedash.total += m.ledgedash;
    s.ldFrames += m.ledgedashFrames;
    for (const k of ["waveshine", "multishine"] as const) {
      if (m[k] === undefined) continue; // not Fox or Falco in this game
      c[k].made += m[k];
      c[k].total++;
    }
  }
}

/** Whole percents of three counts that add up to exactly 100 (largest remainder). */
export function percents(a: number, b: number, c: number): [number, number, number] {
  const sum = a + b + c;
  if (!sum) return [0, 0, 0];
  const raw = [a, b, c].map((x) => (x * 100) / sum);
  const out = raw.map(Math.floor);
  const order = raw.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((x, y) => y.r - x.r);
  for (let k = 0; k < 100 - out.reduce((n, x) => n + x, 0); k++) out[order[k].i]++;
  return out as [number, number, number];
}

/** How many a game, to one decimal place. */
export const perGame = (c: Count): number | null => (c.total ? Math.round((c.made / c.total) * 10) / 10 : null);

/** A count as a whole percent, or null with nothing counted. */
export const rate = (c: Count): number | null => (c.total ? Math.round((c.made / c.total) * 100) : null);

/**
 * The tech check for one player (`me`, as slippiStats' playerKey) across the games read. "Now" is the latest day
 * that has dated games (a tournament is usually one day); "before" is every earlier day, shown once it has
 * BEFORE_MIN games. Undated games count as now. Null when the player isn't in any game read from a replay file.
 */
export function techCheck(games: ReplayGame[], me: string): TechCheck | null {
  const mine = games.flatMap((g) => {
    const p = g.players.find((x) => playerKey(x) === me);
    return p && p.techs ? [{ p, day: g.startAt && !Number.isNaN(Date.parse(g.startAt)) ? dayKey(g.startAt) : null }] : [];
  });
  if (!mine.length) return null;
  const day = mine.reduce<string | null>((d, x) => (x.day && (!d || x.day > d) ? x.day : d), null);
  const now = ZERO();
  const before = ZERO();
  let nNow = 0;
  let nBefore = 0;
  for (const x of mine) {
    if (x.day && day && x.day < day) {
      add(before, x.p);
      nBefore++;
    } else {
      add(now, x.p);
      nNow++;
    }
  }
  const showBefore = nBefore >= BEFORE_MIN;
  const lines: TechLine[] = LINES.filter(({ key, kind }) => {
    const n = now.c[key];
    const b = before.c[key];
    // A rate needs something counted now; a per-game count needs games, and some of the move now or before.
    return kind === "rate" ? n.total > 0 : n.total > 0 && n.made + b.made > 0;
  }).map(({ key, kind, trouble }) => ({
    key,
    kind,
    now: now.c[key],
    before: showBefore && before.c[key].total > 0 ? before.c[key] : null,
    trouble,
    ...(key === "ledgedash" ? { avgFrames: now.c.ledgedash.made ? Math.round((now.ldFrames / now.c.ledgedash.made) * 10) / 10 : null } : {}),
  }));
  const teched = now.dir.in + now.dir.away + now.dir.neutral;
  const [pin, paway, pneutral] = percents(now.dir.in, now.dir.away, now.dir.neutral);
  return {
    games: nNow,
    day: nBefore > 0 ? day : null,
    beforeGames: showBefore ? nBefore : 0,
    lines,
    spread: teched >= SPREAD_MIN ? { in: pin, away: paway, neutral: pneutral, n: teched } : null,
  };
}
