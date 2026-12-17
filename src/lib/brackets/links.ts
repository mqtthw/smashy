// The lines of the bracket tree (round 1570): which set's winner plays in which later set, on the same
// side of the bracket. Worked out from what every source already gives: a played slot holds the player
// who won an earlier set; an empty slot says "Winner of B". Players dropping in from the winners side
// ("Loser of B") get no line: their set is in the other tree. Shared by server and browser code.
import type { BracketRound, BracketSet } from "./types";

/** The winner of set `from` plays in slot `slot` of set `to`. */
export type SetLink = { from: string; to: string; slot: 0 | 1 };

const WINNER_OF = /^Winner of (.+)$/;

/**
 * One side's rounds with each round's sets in the order the tree needs: a set sits level with the sets
 * that feed it, so the lines don't cross. (Sources list a round's sets by their letters, which isn't
 * always bracket order: start.gg's quarter-finals came as AA, AB, Y, Z.) A set nothing feeds keeps its
 * place in the list.
 */
export function treeOrder(rounds: BracketRound[], links: SetLink[] = bracketLinks(rounds)): BracketRound[] {
  const feeders = new Map<string, string[]>();
  for (const l of links) feeders.set(l.to, [...(feeders.get(l.to) ?? []), l.from]);
  const at = new Map<string, number>(); // how far down its round a set sits, 0 to 1
  return rounds.map((round) => {
    const n = round.sets.length;
    // Fed sets are sorted among themselves by where their feeders sit; a set nothing feeds stays in
    // its own slot of the list. (Mixing the two kinds in one sort made lines cross in a half-played
    // 24-player bracket hosted on Smashy, where some sets' feeders are hidden byes.)
    const fed = round.sets
      .map((s, i) => {
        const from = (feeders.get(s.id) ?? []).map((id) => at.get(id)).filter((x): x is number => x !== undefined);
        return { s, i, key: from.length ? from.reduce((a, b) => a + b, 0) / from.length : null };
      })
      .filter((x): x is { s: BracketSet; i: number; key: number } => x.key !== null)
      .sort((a, b) => a.key - b.key || a.i - b.i);
    const fedIds = new Set(fed.map((x) => x.s.id));
    let next = 0;
    const sets = round.sets.map((s) => (fedIds.has(s.id) ? fed[next++].s : s));
    sets.forEach((s, i) => at.set(s.id, (i + 0.5) / n));
    return { ...round, sets };
  });
}

/** The links inside one side's rounds (pass the winners rounds or the losers rounds, earliest first). */
export function bracketLinks(rounds: BracketRound[]): SetLink[] {
  const links: SetLink[] = [];
  const fed = new Set<string>(); // a set's winner goes to one place only
  const earlierByIdentifier = new Map<string, BracketSet>();
  rounds.forEach((round, i) => {
    for (const s of round.sets) {
      ([0, 1] as const).forEach((slot) => {
        const p = s.players[slot];
        let from: BracketSet | undefined;
        if (p) {
          // The latest earlier set this player won.
          for (let j = i - 1; j >= 0 && !from; j--) {
            from = rounds[j].sets.find((x) => x.state === "done" && x.players.some((q) => q?.won && q.entrantId === p.entrantId));
          }
        } else {
          const m = s.waitingOn[slot]?.match(WINNER_OF);
          if (m) from = earlierByIdentifier.get(m[1]);
        }
        if (from && !fed.has(from.id)) {
          fed.add(from.id);
          links.push({ from: from.id, to: s.id, slot });
        }
      });
    }
    // Only sets from earlier rounds can feed a later one (a set never waits on its own round).
    for (const s of round.sets) if (s.identifier) earlierByIdentifier.set(s.identifier, s);
  });
  return links;
}
