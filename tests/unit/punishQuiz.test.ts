import { describe, expect, it } from "vitest";
import { hitStrings, missBefore, PUNISH_MOVES, punishChoices, punishMove, punishQuestions, punishShare } from "@/lib/punishQuiz";
import type { ReplayEvent, Track, Watch } from "@/lib/replayWatch";

const N = 2000;
// In hitstun (the game's action state 86) the whole game unless a test says otherwise.
const track = (port: number, follower = false, states: [number, number, number][] = []): Track => {
  const state = new Uint16Array(N).fill(86);
  for (const [from, to, s] of states) state.fill(s, from, to);
  return { port, follower, name: `P${port}`, hitlag: new Uint8Array(N).fill(5), state } as unknown as Track;
};
const punish = (attacker: number, hits: [number, number][]): ReplayEvent => ({
  kind: "punish", start: hits[0][0], end: hits.at(-1)![0], attacker, victim: attacker === 1 ? 2 : 1, damage: 30, moves: hits.length, killed: false, opening: "neutral-win",
  hits: hits.map(([at, move]) => ({ at, move })),
});
const watch = (events: ReplayEvent[], tracks = [track(1), track(2)]): Pick<Watch, "events" | "tracks" | "frames"> => ({ events, tracks, frames: N });
// A steady "random" so the choices' order is fixed.
const seq = () => {
  let i = 0;
  return () => ((i++ * 0.37) % 1);
};

describe("call the punish", () => {
  it("names Slippi's moves, and leaves out the ones it doesn't ask about", () => {
    expect(punishMove(2)).toBe("jab");
    expect(punishMove(5)).toBe("jab");
    expect(punishMove(14)).toBe("fair");
    expect(punishMove(21)).toBe("downB");
    expect(punishMove(56)).toBe("dthrow");
    for (const id of [1, 50, 51, 52, 61, 62, 99]) expect(punishMove(id)).toBeNull();
  });

  it("asks for the next move after the opener, stopping after its freeze", () => {
    const [q] = punishQuestions(watch([punish(1, [[400, 21], [440, 16], [470, 16]])]), seq());
    expect(q.answer).toBe("uair");
    expect(q.opener).toBe("downB");
    expect(q.stop).toBe(400 + 5 + 2);
    expect(q.hitAt).toBe(440);
    expect(q.from).toBe(250);
    expect(q.to).toBe(530);
    expect(q.choices).toHaveLength(4);
    expect(new Set(q.choices).size).toBe(4);
    expect(q.choices).toContain("uair");
  });

  it("skips the opener's own further hits and pummels", () => {
    // A two-hit nair, a grab with pummels, then a throw.
    const [a] = punishQuestions(watch([punish(1, [[400, 13], [404, 13], [450, 14]])]), seq());
    expect(a.answer).toBe("fair");
    const [b] = punishQuestions(watch([punish(2, [[600, 52], [620, 52], [650, 56]])]), seq());
    expect(b.answer).toBe("dthrow");
    expect(b.grabbed).toBe(true);
    expect([...b.choices].sort()).toEqual(["bthrow", "dthrow", "fthrow", "uthrow"]);
  });

  it("leaves out punishes it can't ask fairly", () => {
    const qs = punishQuestions(
      watch([
        punish(1, [[400, 13]]), // one hit
        punish(1, [[600, 14], [900, 16]]), // next hit five seconds later
        punish(1, [[1000, 14], [1030, 50]]), // next is a getup attack
        punish(1, [[1200, 14], [1203, 16]]), // too close to stop before it
      ]),
      seq(),
    );
    expect(qs).toEqual([]);
  });

  it("stops before the punishing move has started, so the frozen picture doesn't show it (round 1347)", () => {
    // The up air (67) that hits at 440 began at 432: the clip used to stop at 434 at the latest, two frames into it.
    const hits: [number, number][] = [[400, 21], [440, 16]];
    const late = track(1, false, [[420, 432, 14], [432, 445, 67]]);
    const slow = track(2);
    slow.hitlag.fill(60); // a long freeze, so the old stop would be the 6 frames before the hit
    expect(punishQuestions(watch([punish(1, hits)], [late, slow]), seq())[0].stop).toBe(431);
    // A move that began well after the freeze changes nothing.
    expect(punishQuestions(watch([punish(1, hits)], [late, track(2)]), seq())[0].stop).toBe(407);
    // A miss question: the down tilt (57) that punishes the missed grab began at 505.
    const victim = track(2, false, [[480, 530, 212]]);
    victim.hitlag.fill(0, 480, 530);
    const qs = punishQuestions(watch([punish(1, [[530, 9], [560, 16]])], [track(1, false, [[505, 535, 57]]), victim]), seq());
    expect(qs.find((q) => q.missed)!.stop).toBe(504);
  });

  it("doesn't ask about a hit that came after the other player got out and did something (round 1173)", () => {
    // Back air at 400; the other player lands, stands (14) and misses a grab (212) at 480; down tilt at 530, up air at 560.
    const hits: [number, number][] = [[400, 15], [530, 9], [560, 16]];
    const victim = track(2, false, [[450, 480, 14], [480, 510, 212], [510, 530, 14]]);
    const qs = punishQuestions(watch([punish(1, hits)], [track(1), victim]), seq());
    expect(qs.map((q) => [q.opener, q.answer])).toEqual([["dtilt", "uair"]]);
    // Standing free for more than half a second ends a string too; a tech (199) and a short stand don't.
    const s = (states: [number, number, number][]) => hitStrings(hits.map(([at, move]) => ({ at, move })), track(2, false, states)).length;
    expect(s([[450, 500, 14]])).toBe(2);
    expect(s([[450, 500, 199], [500, 525, 14]])).toBe(1);
    expect(s([])).toBe(1);
  });

  it("asks what a missed move was punished with (round 1174)", () => {
    // The other player's grab (212) misses from 480 and is still going when a down tilt lands at 530; an up air follows.
    const victim = track(2, false, [[480, 530, 212]]);
    victim.hitlag.fill(0, 480, 530);
    const qs = punishQuestions(watch([punish(1, [[530, 9], [560, 16]])], [track(1), victim]), seq());
    const miss = qs.find((q) => q.missed)!;
    expect([miss.missed, miss.answer, miss.opener, miss.stop, miss.hitAt]).toEqual(["grab", "dtilt", null, 510, 530]);
    expect(new Set(miss.choices).size).toBe(4);
    expect(miss.choices).toContain("grab");
    expect(qs.filter((q) => !q.missed).map((q) => q.answer)).toEqual(["uair"]);
    // Not a miss: it froze on something (a hit or a shield), the other player took it on shield, or it had only just started.
    const p1 = track(1);
    expect(missBefore(victim, p1, 530)?.move).toBe("grab");
    expect(missBefore(victim, p1, 495)).toBeNull();
    expect(missBefore(victim, track(1, false, [[500, 505, 181]]), 530)).toBeNull();
    victim.hitlag[500] = 3;
    expect(missBefore(victim, p1, 530)).toBeNull();
  });

  it("a missed move punished with a grab has the grab as its answer, from where it took hold", () => {
    // A forward smash (60) misses from 600; grabbed (226) at 650, pummelled at 670, thrown at 690.
    const victim = track(2, false, [[600, 650, 60], [650, 690, 226]]);
    victim.hitlag.fill(0, 600, 650);
    const qs = punishQuestions(watch([punish(1, [[670, 52], [690, 56]])], [track(1), victim]), seq());
    const miss = qs.find((q) => q.missed)!;
    expect([miss.missed, miss.answer, miss.hitAt]).toEqual(["fsmash", "grab", 650]);
    expect(qs.find((q) => q.grabbed)?.answer).toBe("dthrow");
  });

  it("always picks a punished miss when the game has one", () => {
    const victim = track(2, false, [[880, 930, 212]]);
    victim.hitlag.fill(0, 880, 930);
    const many = [100, 300, 500, 700, 930].map((at) => punish(1, [[at, 14], [at + 30, 16]]));
    for (let i = 0; i < 20; i++) expect(punishQuestions(watch(many, [track(1), victim]), Math.random, 2).some((q) => q.missed)).toBe(true);
  });

  it("only plays one-on-one games, at most `most` questions, in game order", () => {
    const many = [100, 300, 500, 700, 900].map((at) => punish(1, [[at, 14], [at + 30, 16]]));
    const qs = punishQuestions(watch(many), Math.random, 3);
    expect(qs).toHaveLength(3);
    expect(qs.map((q) => q.from)).toEqual([...qs.map((q) => q.from)].sort((a, b) => a - b));
    expect(punishQuestions(watch(many, [track(1), track(2), track(3)]))).toEqual([]);
    // Nana doesn't count as a third player.
    expect(punishQuestions(watch(many, [track(1), track(1, true), track(2)])).length).toBeGreaterThan(0);
  });

  it("picks wrong choices the player landed first", () => {
    const c = punishChoices("fair", ["fair", "dair", "nair", "upB"], seq());
    expect([...c].sort()).toEqual(["dair", "fair", "nair", "upB"]);
    const d = punishChoices("jab", [], seq());
    expect(d).toContain("jab");
    expect(d.every((m) => (PUNISH_MOVES as readonly string[]).includes(m))).toBe(true);
  });

  it("shares a line of squares", () => {
    expect(punishShare([true, false, true])).toBe("🟩🟥🟩");
  });
});
