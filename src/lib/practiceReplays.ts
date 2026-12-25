// Slippi replays into the practice log (round 1275): the games read on the Replays page become one log entry per
// day, with wins and losses per opponent character (so "Your matchups" fills in) and the in-game L-cancel rate as
// a counted line (so it gets a trend like any drill). Read on this device; only the summary lines are saved.
import { characterKey } from "./characters";
import { dayKey, LIMITS, meleeName, type PracticeSession, type SessionBlock } from "./practice";
import { playerKey, type ReplayGame } from "./slippiStats";

/** Slippi's short character names, as the Smashy roster slugs. */
const SHORT: Record<string, string> = {
  Falcon: "captain-falcon", DK: "donkey-kong", "G&W": "mr-game-and-watch", ICs: "ice-climbers", Popo: "ice-climbers",
  Puff: "jigglypuff", YLink: "young-link", Doc: "dr-mario", Ganon: "ganondorf",
};
export const replayCharacter = (name: string): string | null => {
  const key = SHORT[name] ?? characterKey(name);
  return meleeName(key) ? key : null;
};

/**
 * A stable id per player and day, shaped like a UUID, so adding the same replays twice adds nothing. `owner`: the
 * account it's for, since two accounts can have the same player's day (or both be "Port 1").
 */
export function replayDayId(me: string, day: string, owner?: string | null): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193, h3 = 0x9e3779b9, h4 = 0x85ebca6b;
  for (const ch of `smashy-replays:${me}:${day}${owner ? `:${owner}` : ""}`) {
    const c = ch.codePointAt(0)!;
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822507) >>> 0;
    h3 = Math.imul(h3 ^ c, 3266489909) >>> 0;
    h4 = Math.imul(h4 ^ c, 668265263) >>> 0;
  }
  const hex = [h1, h2, h3, h4].map((x) => x.toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function replaySessions(games: ReplayGame[], me: string, words: { routine: string; games: string; lcancel: string }, owner?: string | null): PracticeSession[] {
  const days = new Map<string, { start: string; frames: number; vs: Map<string, { w: number; l: number }>; lw: number; ll: number }>();
  for (const g of games) {
    const mine = g.players.find((p) => playerKey(p) === me);
    if (!mine || !g.startAt || Number.isNaN(Date.parse(g.startAt))) continue;
    const opp = g.players.find((p) => p !== mine)!;
    const day = dayKey(g.startAt);
    const d = days.get(day) ?? { start: g.startAt, frames: 0, vs: new Map(), lw: 0, ll: 0 };
    if (g.startAt < d.start) d.start = g.startAt;
    d.frames += g.frames;
    d.lw += mine.lCancels.success;
    d.ll += mine.lCancels.fail;
    if (mine.won !== null) {
      const k = replayCharacter(opp.character) ?? "";
      const e = d.vs.get(k) ?? { w: 0, l: 0 };
      if (mine.won) e.w++;
      else e.l++;
      d.vs.set(k, e);
    }
    days.set(day, d);
  }
  return [...days.entries()].map(([day, d]) => {
    const blocks: SessionBlock[] = [...d.vs.entries()]
      .sort((a, b) => b[1].w + b[1].l - (a[1].w + a[1].l))
      .slice(0, LIMITS.blocks - 1)
      .map(([vs, e]) => ({ title: vs ? `${words.games} · ${meleeName(vs)}` : words.games, minutes: 0, hits: e.w, misses: e.l, games: true as const, ...(vs ? { vs } : {}) }));
    if (d.lw + d.ll) blocks.push({ title: words.lcancel, minutes: 0, hits: d.lw, misses: d.ll });
    return { id: replayDayId(me, day, owner), startedAt: new Date(d.start).toISOString(), minutes: Math.min(720, Math.round(d.frames / 3600)), routine: words.routine, blocks, note: "" };
  });
}

/** The days not in the log yet, the ones added before the ids had an owner included. */
export function newReplayDays(list: PracticeSession[], me: string, log: PracticeSession[]): PracticeSession[] {
  const known = new Set(log.map((s) => s.id));
  return list.filter((s) => !known.has(s.id) && !known.has(replayDayId(me, dayKey(s.startedAt))));
}
