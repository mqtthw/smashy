import { describe, expect, it } from "vitest";
import { AFTER, BEFORE, nameChoices, nameQuestion, playerByCode } from "@/lib/namePlayer";
import { NAME_PLAYERS, type NamePlayer } from "@/lib/namePlayer.data";
import type { ReplayEvent, Track, Watch } from "@/lib/replayWatch";

const LIST: NamePlayer[] = [
  { tag: "A", id: 1, codes: ["AAA#1"], characters: ["Fox"] },
  { tag: "B", id: 2, codes: ["BBB#2"], characters: ["Fox"] },
  { tag: "C", id: 3, codes: ["CCC#3"], characters: ["Fox", "Marth"] },
  { tag: "D", id: 4, codes: ["DDD#4"], characters: ["Sheik"] },
  { tag: "E", id: 5, codes: ["EEE#5"], characters: ["Peach"] },
  { tag: "F", id: 6, codes: ["FFF#6"], characters: ["Fox"] },
];
const N = 3600;
const track = (port: number, code: string | null, character: number, follower = false) => ({ port, code, character, follower, name: `Port ${port}` }) as unknown as Track;
const punish = (attacker: number, start: number): ReplayEvent => ({ kind: "punish", start, end: start + 60, attacker, victim: attacker === 1 ? 2 : 1, damage: 20, moves: 2, killed: false, opening: "neutral-win" }) as ReplayEvent;
const chars: Record<number, string> = { 2: "Fox", 9: "Marth" };
const characterOf = (id: number) => chars[id] ?? null;
const watch = (tracks: Track[], events: ReplayEvent[] = []): Pick<Watch, "events" | "tracks" | "frames"> => ({ tracks, events, frames: N });

describe("who's playing", () => {
  it("finds a listed player by code, any case", () => {
    expect(playerByCode("bbb#2", LIST)?.tag).toBe("B");
    expect(playerByCode("ZZZ#9", LIST)).toBeNull();
    expect(playerByCode(null, LIST)).toBeNull();
  });

  it("offers four, the answer among them, those on the same character first", () => {
    const choices = nameChoices(LIST[0], "Fox", Math.random, LIST);
    expect(choices).toHaveLength(4);
    expect(choices.map((p) => p.id).sort()).toEqual([1, 2, 3, 6]);
  });

  it("builds a looping clip around a punish by the listed player, names hidden", () => {
    const w = watch([track(1, "ccc#3", 9), track(2, "XYZ#1", 2)], [punish(2, 1000), punish(1, 1500), punish(1, 100)]);
    const q = nameQuestion(w, characterOf, () => 0, LIST)!;
    expect(q.answer.tag).toBe("C");
    expect(q.port).toBe(1);
    expect(q.from).toBe(1500 - BEFORE);
    expect(q.to).toBe(1500 + AFTER);
    expect(q.loop).toBe(true);
    expect(q.names).toEqual({ 1: "Marth (P1)", 2: "Fox (P2)" });
    expect(q.choices.some((p) => p.id === 3)).toBe(true);
  });

  it("uses the middle of the game when they have no punish, and skips games without a listed player or doubles", () => {
    const q = nameQuestion(watch([track(1, "AAA#1", 2), track(2, null, 9)]), characterOf, () => 0, LIST)!;
    expect(q.from).toBe(N / 2 - BEFORE);
    expect(nameQuestion(watch([track(1, "QQQ#1", 2), track(2, null, 9)]), characterOf, () => 0, LIST)).toBeNull();
    expect(nameQuestion(watch([track(1, "AAA#1", 2), track(2, null, 9), track(3, null, 2)]), characterOf, () => 0, LIST)).toBeNull();
  });

  it("the real list: upper-case codes, no code twice, enough players to offer four", () => {
    const codes = NAME_PLAYERS.flatMap((p) => p.codes);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(c).toBe(c.toUpperCase());
    expect(NAME_PLAYERS.length).toBeGreaterThanOrEqual(4);
    for (const p of NAME_PLAYERS) expect(p.characters.length).toBeGreaterThan(0);
  });
});
