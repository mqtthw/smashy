// Call the punish (round 1147, docs/arcade-games-plan.md game 1; Matthew picked it from a list of new Arcade games): a
// real tournament game from Lunar Melee plays in Smashy's replay player and stops just after someone lands an opening
// hit; the question is which move they hit with next. The answer is what the player really did, from Slippi's own
// record of the punish (its "conversion": each hit's frame and move), so it's checked against the game, never against
// Smashy's opinion of what was best. The wrong choices are other moves the same player landed in the same game.
//
// Round 1173 (Rocco, in Smashy's Discord: "keeps giving weird interactions where the follow up happens after the game
// state changes ... the combo alr ended"): Slippi keeps one punish going until the player who was hit has been free
// on the ground for 45 frames, so a punish can hold a hit, the other player getting up and missing a grab, and then
// the hit that punished the grab. The game asked about that last hit as if it followed the first. Now a punish is cut
// into strings wherever the player who was hit did something of their own (stringEnds below), and a question's two
// hits always come from one string.
//
// Round 1174 (Rocco again: "it should ask how the shiek punishes the missed grab from Gannon"; Matthew: "Yes, build
// it"): a second kind of question. When a player's grab or attack touches nothing (no hit, no shield) and the other
// player hits or grabs them while they're still stuck in it, the game stops once the miss is plain and asks what it
// was punished with. A grab is one of the choices there.
//
// Pure: questions from a replay already read for watching (lib/replayWatch.ts).

import type { PunishHit, Track, Watch } from "@/lib/replayWatch";

/** The moves asked about (the names come from history.arcade.mv.* and history.arcade.punish.mv.*). */
export const PUNISH_MOVES = [
  "jab", "dashAttack", "ftilt", "utilt", "dtilt", "fsmash", "usmash", "dsmash",
  "nair", "fair", "bair", "uair", "dair",
  "neutralB", "sideB", "upB", "downB",
  "fthrow", "bthrow", "uthrow", "dthrow",
] as const;
export type PunishMove = (typeof PUNISH_MOVES)[number];
const THROWS: PunishMove[] = ["fthrow", "bthrow", "uthrow", "dthrow"];
/** An answer: a move, or (only when a miss is punished) a grab. */
export type PunishAnswer = PunishMove | "grab";
/** A move that can be asked about as missed. */
export type MissMove = Exclude<PunishMove, "neutralB" | "sideB" | "upB" | "downB" | "fthrow" | "bthrow" | "uthrow" | "dthrow"> | "grab" | "dashGrab";

/**
 * Slippi's move number (its MoveId) as one of the moves asked about; null for the ones that aren't asked about
 * (pummels, getup and ledge attacks, and "misc": hits Slippi can't name).
 */
export function punishMove(id: number): PunishMove | null {
  if (id >= 2 && id <= 5) return "jab"; // the jabs and rapid jab
  const plain: Record<number, PunishMove> = {
    6: "dashAttack", 7: "ftilt", 8: "utilt", 9: "dtilt", 10: "fsmash", 11: "usmash", 12: "dsmash",
    13: "nair", 14: "fair", 15: "bair", 16: "uair", 17: "dair",
    18: "neutralB", 19: "sideB", 20: "upB", 21: "downB",
    53: "fthrow", 54: "bthrow", 55: "uthrow", 56: "dthrow",
  };
  return plain[id] ?? null;
}
const PUMMEL = 52;

/** Frames of the game shown before the opening hit (2.5 seconds), and after the answer's hit (1.5 seconds). */
export const LEAD = 150;
export const TAIL = 90;
/** The next hit has to come within this many frames of the opening one (4 seconds), or it isn't one follow-up. */
const MAX_GAP = 240;
/** Two hits of the same move this close together are one move (a multi-hit aerial, a drill). */
const SAME_MOVE = 30;

export type PunishQuestion = {
  /** The stretch of the game the question plays, as frames of the whole replay. */
  from: number;
  to: number;
  /** Where it stops to ask (just after the opening hit's freeze), and where the answer's hit lands: frames of the whole replay. */
  stop: number;
  hitAt: number;
  /** The players' ports. */
  attacker: number;
  victim: number;
  /** The opening hit (null when it isn't one of the moves asked about, such as a ledge attack). */
  opener: PunishMove | null;
  /** The opening was a grab (Slippi records it from the first pummel). */
  grabbed: boolean;
  /** Round 1174: the question starts from this missed move of the victim's, not from a hit (then opener is null). */
  missed: MissMove | null;
  answer: PunishAnswer;
  /** Four choices, the answer among them, in the order they're shown. */
  choices: PunishAnswer[];
};

/** The player who was hit may be free (out of hitstun, not down, not held) this many frames before the next hit: half a second. */
const FREE_MAX = 30;
/** Still under the hit (the game's action states): hitstun and tumble, lying down, getting up and teching, grabbed, thrown, bounced off a wall, held by a special grab. */
const held = (s: number) => (s >= 75 && s <= 91) || s === 38 || (s >= 183 && s <= 204) || (s >= 223 && s <= 232) || (s >= 239 && s <= 243) || s === 247 || s === 248 || (s >= 266 && s <= 340);
/** Something of their own, which ends the string: lost the stock, an attack, an item, shielding, a grab or throw, a dodge or roll, the ledge, a taunt, a special move. */
const acted = (s: number) => s <= 13 || (s >= 44 && s <= 74) || (s >= 92 && s <= 182) || (s >= 212 && s <= 222) || (s >= 233 && s <= 236) || (s >= 252 && s <= 265) || s >= 341;

/** Between two hits (frames of the whole replay), did the player who was hit get out and do something, or stay free too long? */
export function stringEnds(victim: Pick<Track, "state">, from: number, to: number): boolean {
  let free = 0;
  for (let f = from + 1; f < to; f++) {
    const s = victim.state[f];
    if (acted(s)) return true;
    if (!held(s) && ++free > FREE_MAX) return true;
  }
  return false;
}

/** A punish's hits as strings: a new one starts wherever the player who was hit got out between two hits. */
export function hitStrings(hits: PunishHit[], victim: Pick<Track, "state">): PunishHit[][] {
  const out: PunishHit[][] = [];
  hits.forEach((h, i) => {
    if (i === 0 || stringEnds(victim, hits[i - 1].at, h.at)) out.push([h]);
    else out.at(-1)!.push(h);
  });
  return out;
}

/** The grab or attack a player is in (the game's action states; an aerial's landing counts as the aerial), if it's one a miss question names. */
export function missMove(s: number): MissMove | null {
  if (s >= 44 && s <= 49) return "jab";
  if (s === 50) return "dashAttack";
  if (s >= 51 && s <= 55) return "ftilt";
  if (s === 56) return "utilt";
  if (s === 57) return "dtilt";
  if (s >= 58 && s <= 62) return "fsmash";
  if (s === 63) return "usmash";
  if (s === 64) return "dsmash";
  if (s >= 65 && s <= 74) return (["nair", "fair", "bair", "uair", "dair"] as const)[(s - 65) % 5];
  if (s === 212) return "grab";
  if (s === 214) return "dashGrab";
  return null;
}
/** A miss is only called once the move has been going this long, so it has come out: a grab's reach is over by then,
 *  and nearly every attack's first hitting frame is past (the slowest smashes hit around frame 21). */
const OUT_GRAB = 14;
const OUT_ATTACK = 24;
/** A miss question stops at most this many frames before the punishing hit, and never fewer than GAP before. */
const MISS_STOP = 20;
const GAP = 6;
const SHIELD_HIT = 181;
const captured = (s: number) => (s >= 223 && s <= 232) || (s >= 239 && s <= 243);

/**
 * The miss a hit at frame `at` punished: the victim was still in a grab or attack that had touched nothing (no freeze
 * of their own, and the other player never took it on shield), and it had been out long enough to stop and ask.
 */
export function missBefore(victim: Pick<Track, "state" | "hitlag">, attacker: Pick<Track, "state">, at: number): { move: MissMove; stop: number; start: number } | null {
  const move = at > 0 ? missMove(victim.state[at - 1]) : null;
  if (!move) return null;
  let start = at - 1;
  while (start > 0 && missMove(victim.state[start - 1]) === move) start--;
  for (let f = start; f < at; f++) if (victim.hitlag[f] > 0 || attacker.state[f] === SHIELD_HIT) return null;
  const out = start + (move === "grab" || move === "dashGrab" ? OUT_GRAB : OUT_ATTACK);
  if (out > at - GAP) return null;
  return { move, start, stop: Math.max(out, at - MISS_STOP) };
}

/** The frame a player went into the action they are in at frame `at` (where the move that hits then began). */
export function moveBegan(t: Pick<Track, "state">, at: number): number {
  let f = at;
  while (f > 0 && t.state[f - 1] === t.state[at]) f--;
  return f;
}

/** The frame before a move began, when it began after `floor` (else no limit: it was already going, nothing to hide). */
const before = (began: number, floor: number) => (began > floor ? began - 1 : Infinity);

/** The first later hit that is a new move (not the opener's own further hits), if it's one asked about. */
function nextHit(hits: PunishHit[]): PunishHit | null {
  let prev = hits[0];
  for (const h of hits.slice(1)) {
    if (h.move === PUMMEL) {
      prev = h;
      continue;
    }
    if (h.move === prev.move && h.at - prev.at < SAME_MOVE) {
      prev = h;
      continue;
    }
    return punishMove(h.move) ? h : null;
  }
  return null;
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Four choices for a punished miss: the answer, a grab, and others this player landed in the game first. */
export function missChoices(answer: PunishAnswer, landed: Iterable<PunishMove>, random: () => number): PunishAnswer[] {
  const theirs = shuffle([...new Set(landed)].filter((m) => m !== answer && !THROWS.includes(m)), random);
  const rest = shuffle(PUNISH_MOVES.filter((m) => m !== answer && !theirs.includes(m) && !THROWS.includes(m)), random);
  const others: PunishAnswer[] = [...theirs, ...rest];
  if (answer !== "grab") others.unshift("grab");
  return shuffle([answer, ...others.slice(0, 3)], random);
}

/** Four choices: the answer and three others, the ones this player landed in the game first. After a grab, the four throws. */
export function punishChoices(answer: PunishMove, landed: Iterable<PunishMove>, random: () => number, afterGrab = false): PunishMove[] {
  if (afterGrab && THROWS.includes(answer)) return shuffle(THROWS, random);
  const theirs = shuffle([...new Set(landed)].filter((m) => m !== answer && !THROWS.includes(m)), random);
  const rest = shuffle(PUNISH_MOVES.filter((m) => m !== answer && !theirs.includes(m) && !THROWS.includes(m)), random);
  return shuffle([answer, ...[...theirs, ...rest].slice(0, 3)], random);
}

/**
 * The questions a game gives: every string of hits in a one-on-one punish whose opening hit is followed by another
 * move within four seconds; and (round 1174) every string that opens by punishing a miss. At most `most`, picked at random and put in the order they happen.
 */
export function punishQuestions(w: Pick<Watch, "events" | "tracks" | "frames">, random: () => number = Math.random, most = 3): PunishQuestion[] {
  const players = w.tracks.filter((t) => !t.follower);
  if (players.length !== 2) return [];
  // The moves each player landed in the game, for the wrong choices.
  const landed = new Map<number, Set<PunishMove>>();
  for (const e of w.events) {
    if (e.kind !== "punish") continue;
    const set = landed.get(e.attacker) ?? new Set<PunishMove>();
    for (const h of e.hits ?? []) {
      const m = punishMove(h.move);
      if (m) set.add(m);
    }
    landed.set(e.attacker, set);
  }
  const all: PunishQuestion[] = [];
  for (const e of w.events) {
    if (e.kind !== "punish" || !e.hits || e.hits.length < 2) continue;
    const victim = players.find((t) => t.port === e.victim);
    const attacker = players.find((t) => t.port === e.attacker);
    if (!victim || !attacker) continue;
    for (const hits of hitStrings(e.hits, victim)) {
      const first = hits[0];
      // A punished miss. A grab is recorded from its first pummel or its throw, so go back to where it took hold.
      const firstMove = punishMove(first.move);
      const viaGrab = first.move === PUMMEL || (firstMove !== null && THROWS.includes(firstMove));
      let grabAt = first.at;
      if (viaGrab) while (grabAt > 1 && captured(victim.state[grabAt - 1])) grabAt--;
      const miss = missBefore(victim, attacker, grabAt);
      const missAnswer: PunishAnswer | null = viaGrab ? "grab" : firstMove;
      if (miss && missAnswer) {
        all.push({
          from: Math.max(0, miss.stop - LEAD),
          to: Math.min(w.frames - 1, grabAt + TAIL),
          // Round 1347: before the punishing move starts where there is room, so the frozen picture doesn't show it.
          stop: Math.min(miss.stop, before(moveBegan(attacker, grabAt), miss.start + 6)),
          hitAt: grabAt,
          attacker: e.attacker,
          victim: e.victim,
          opener: null,
          grabbed: false,
          missed: miss.move,
          answer: missAnswer,
          choices: missChoices(missAnswer, landed.get(e.attacker) ?? [], random),
        });
      }
      const next = nextHit(hits);
      if (!next || next.at - first.at > MAX_GAP) continue;
      // Stops once the opening hit's freeze is over, and always a few frames before the next hit comes out.
      // Round 1347: and before the move that lands it has started, where it started after the opening hit (it stopped
      // as late as 6 frames before the hit, with the answer already on screen in the frozen picture).
      const stop = Math.min(first.at + Math.max(1, victim.hitlag[first.at] ?? 0) + 2, next.at - 6, before(moveBegan(attacker, next.at), first.at + 1));
      if (stop <= first.at) continue;
      const answer = punishMove(next.move)!;
      const afterGrab = hits.some((h) => h.move === PUMMEL && h.at < next.at) || THROWS.includes(answer);
      all.push({
        from: Math.max(0, first.at - LEAD),
        to: Math.min(w.frames - 1, next.at + TAIL),
        stop,
        hitAt: next.at,
        attacker: e.attacker,
        victim: e.victim,
        opener: first.move === PUMMEL ? null : punishMove(first.move),
        grabbed: first.move === PUMMEL,
        missed: null,
        answer,
        choices: punishChoices(answer, landed.get(e.attacker) ?? [], random, afterGrab),
      });
    }
  }
  // Punished misses are rare (about one a game), so one of them is always among the picks when the game has any.
  const mixed = shuffle(all, random);
  const miss = mixed.find((q) => q.missed);
  return (miss ? [miss, ...mixed.filter((q) => q !== miss)] : mixed).slice(0, most).sort((a, b) => a.from - b.from);
}

/** A round's result as a line of squares to share. */
export const punishShare = (answers: boolean[]) => answers.map((a) => (a ? "🟩" : "🟥")).join("");
