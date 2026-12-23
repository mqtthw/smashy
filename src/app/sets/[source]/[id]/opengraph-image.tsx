// Link preview for a set: a scoreboard (both players, the score, who won), the round and tournament.
// Bracket data is public (it comes from start.gg / parry.gg), and getSet is cached.
// Drawn in the frame of lib/ogCard.tsx. Next names the picture by a fingerprint of THIS file, so after a look
// change in ogCard, edit this note too (CARD_LOOK below) or Discord keeps showing its old copy.
// CARD_LOOK: 4 (the visual overhaul: a slanted plane in the section's color)
import { getSet, isSource } from "@/lib/brackets";
import type { SetDetail, SetPlayer } from "@/lib/brackets/types";
import { GAMES } from "@/lib/games";
import { BRAND, clip, GAME_COLOR, lines, MUTED, NO_STORE, OG_SIZE, OG_TYPE, renderOg, ScoreRows, siteCard } from "@/lib/ogCard";
import { scoreText } from "@/lib/brackets/score";

export const alt = "A set on Smashy";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

/** One side of the scoreboard: their name (or what the spot waits for) and score. */
function side(set: SetDetail, i: 0 | 1) {
  const p: SetPlayer | null = set.players[i];
  const score = p ? scoreText(p.score, set.players[1 - i]?.score) || null : null;
  return {
    prefix: p?.prefix ? clip(p.prefix, 14) : null,
    name: p ? clip(p.name, 22) : clip(set.waitingOn[i] ?? "TBD", 30),
    score: set.state !== "pending" || score !== null ? (score ?? "–") : null,
    dim: set.state === "done" && !!p && !p.won,
  };
}

export default async function Image({ params }: { params: Promise<{ source: string; id: string }> }) {
  const { source, id } = await params;
  if (!isSource(source)) return siteCard();
  // A busy or slow start.gg/parry.gg throws: that generic card isn't kept (round 1250), so the next preview
  // tries again. Before, it was kept an hour (a day stale) like a set that really doesn't exist (null).
  let set: SetDetail | null;
  try {
    set = await getSet(source, decodeURIComponent(id));
  } catch {
    return siteCard(NO_STORE);
  }
  if (!set) return siteCard();

  const game = set.event.game;
  const state = set.state === "live" ? "Live" : set.state === "pending" ? "Upcoming" : null;
  return renderOg({
    label: [game ? GAMES[game].short : null, state ?? "Set"].filter(Boolean).join(" · "),
    accent: game ? GAME_COLOR[game] : BRAND,
    section: "events",
    edge: 860,
    wide: true,
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <ScoreRows rows={[side(set, 0), side(set, 1)]} />
        <div style={{ ...lines(1), width: 700, fontSize: 36, color: MUTED }}>{clip(`${set.roundLabel} · ${set.event.tournamentName}`, 44)}</div>
      </div>
    ),
  });
}
