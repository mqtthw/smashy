// Challenge a friend (round 1360, from the Arcade design review): a link that deals the same ten questions of a
// knowledge quiz, with the sender's score to beat. Every ten-question round is dealt from a number (its seed), so any
// finished round can be sent. The link carries the game, the mode, the seed and the score in one `c` parameter
// ("m00-1z141z3-7"); nothing is saved on the server, and nothing stops someone editing the score in a link.
//
// The questions come from the site's frame data in the order the seed gives, so a link opened after that data changes
// (a new character, a corrected number) may deal different questions than the sender saw.

export type ChallengeGame = "melee" | "pplus" | "ultimate";
export type Challenge = { game: ChallengeGame; hard: boolean; hits: boolean; seed: number; score: number };

const LETTER: Record<ChallengeGame, string> = { melee: "m", pplus: "p", ultimate: "u" };
const GAME: Record<string, ChallengeGame> = { m: "melee", p: "pplus", u: "ultimate" };

/** A stream of repeatable 0..1 numbers from a whole number (mulberry32): the same seed deals the same round. */
export function seededStream(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A new round's seed. */
export const newSeed = (random: () => number = Math.random) => Math.floor(random() * 4294967296) >>> 0;

export function challengeCode(c: Challenge): string {
  return `${LETTER[c.game]}${c.hard ? 1 : 0}${c.hits ? 1 : 0}-${c.seed.toString(36)}-${c.score}`;
}

/** The challenge in a page's address ("?c=..."), or null when there is none or it isn't one. */
export function readChallenge(search: string, total: number): Challenge | null {
  const code = new URLSearchParams(search).get("c");
  const m = code ? /^([mpu])([01])([01])-([0-9a-z]{1,7})-(\d{1,2})$/.exec(code) : null;
  if (!m) return null;
  const seed = parseInt(m[4], 36);
  const score = Number(m[5]);
  if (!(seed >= 0 && seed <= 0xffffffff) || score > total) return null;
  return { game: GAME[m[1]], hard: m[2] === "1", hits: m[3] === "1", seed, score };
}

// round 1370: the replay quizzes (Call the punish, Who won the exchange?, Who's playing?). Their questions are cut from
// real games, so a link names the games (Lunar Melee's replay ids) and where each question stops, with the seed every
// game's questions are made from and the sender's score: "?c=seed.score.id-stop-stop.id-stop...".
export type ClipChallenge = { seed: number; score: number; games: { id: string; stops: number[] }[] };

/** The seed one game's questions are made from in a round: the round's seed mixed with the game's id. */
export const gameSeed = (seed: number, replayId: string) => (seed ^ parseInt(replayId.slice(-8), 16)) >>> 0;

export function clipChallengeCode(c: ClipChallenge): string {
  return [c.seed.toString(36), c.score, ...c.games.map((g) => [g.id, ...g.stops].join("-"))].join(".");
}

/** The replay quiz challenge in a page's address, or null: `total` questions in all, each game a Lunar replay id. */
export function readClipChallenge(search: string, total: number): ClipChallenge | null {
  const parts = (new URLSearchParams(search).get("c") ?? "").split(".");
  if (parts.length < 3 || parts.length > total + 2 || !/^[0-9a-z]{1,7}$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) return null;
  const seed = parseInt(parts[0], 36);
  const score = Number(parts[1]);
  const games: ClipChallenge["games"] = [];
  for (const p of parts.slice(2)) {
    const m = /^([0-9a-f]{24})((?:-\d{1,6})+)$/.exec(p);
    if (!m) return null;
    games.push({ id: m[1], stops: m[2].slice(1).split("-").map(Number) });
  }
  if (!(seed <= 0xffffffff) || score > total || games.reduce((n, g) => n + g.stops.length, 0) !== total) return null;
  return { seed, score, games };
}
