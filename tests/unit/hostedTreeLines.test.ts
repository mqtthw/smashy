// The bracket tree's lines (round 1570) on a bracket hosted on Smashy: the engine's own sets, turned
// into the shared bracket shape the way the bracket page does, fresh and half played.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { buildElimination, reportResult } = await import("@/lib/bracketEngine");
const { toBracket } = await import("@/lib/hostedBracket");
const { bracketLinks, treeOrder } = await import("@/lib/brackets/links");
import type { EngineSet } from "@/lib/bracketEngine";
import type { BracketRound } from "@/lib/brackets/types";

const event = { id: "e", name: "Weekly", game: "melee", format: "double_elim", finalFormat: null } as unknown as Parameters<typeof toBracket>[0];
const players = (ids: string[]) => new Map(ids.map((id, i) => [id, { tag: id, seed: i + 1 }])) as unknown as Parameters<typeof toBracket>[2];

/** Plays every set that's ready, better slot winning, `times` over. */
function play(sets: EngineSet[], times: number): EngineSet[] {
  let all = sets;
  for (let n = 0; n < times; n++) {
    const next = all.find((s) => s.state === "ready" || s.state === "live");
    if (!next) break;
    const changed = new Map(reportResult(all, next.key, 1, [2, 0]).map((s) => [s.key, s]));
    all = all.map((s) => changed.get(s.key) ?? s);
  }
  return all;
}

/** No two lines of a side cross: going down a round, the sets they lead to never go back up. */
function crossings(rounds: BracketRound[]): number {
  const links = bracketLinks(rounds);
  const ordered = treeOrder(rounds, links);
  const place = new Map(ordered.flatMap((r, ri) => r.sets.map((s, i) => [s.id, { ri, i }] as const)));
  let bad = 0;
  for (const r of ordered) {
    let last = -1;
    for (const s of r.sets) {
      const to = links.find((l) => l.from === s.id)?.to;
      if (!to) continue;
      const at = place.get(to)!;
      if (at.i < last) bad++;
      last = Math.max(last, at.i);
    }
  }
  return bad;
}

describe("tree lines on a Smashy-hosted bracket", () => {
  for (const size of [5, 8, 11, 13, 16, 24, 32, 48]) {
    const ids = Array.from({ length: size }, (_, i) => `P${i + 1}`);
    for (const played of [0, 3, 5, 9, 15, 400]) {
      it(`${size} players, ${played === 400 ? "finished" : `${played} sets played`}: every shown set that is fed has its lines, none cross`, () => {
        const sets = play(buildElimination(ids, { double: true, bestOf: 3 }), played);
        const bracket = toBracket(event, sets, players(ids), null);
        for (const side of [true, false]) {
          const rounds = bracket.rounds.filter((r) => r.winnersSide === side);
          const links = bracketLinks(rounds);
          const shown = new Set(rounds.flatMap((r) => r.sets.map((s) => s.id)));
          // What the engine says: a shown set whose winner goes to another shown set on this side.
          const expected = sets.filter((s) => shown.has(s.key) && s.winnerTo && shown.has(s.winnerTo.key)).map((s) => `${s.key}>${s.winnerTo!.key}`).sort();
          expect(links.map((l) => `${l.from}>${l.to}`).sort()).toEqual(expected);
          expect(crossings(rounds)).toBe(0);
        }
      });
    }
  }

  it("a slot a bye dropped into reads Bye, never Loser of ?", () => {
    const ids = Array.from({ length: 24 }, (_, i) => `P${i + 1}`);
    const bracket = toBracket(event, buildElimination(ids, { double: true, bestOf: 3 }), players(ids), null);
    const labels = bracket.rounds.flatMap((r) => r.sets.flatMap((x) => x.waitingOn)).filter(Boolean);
    expect(labels).toContain("Bye");
    expect(labels.some((l) => l!.includes("?"))).toBe(false);
  });
});
