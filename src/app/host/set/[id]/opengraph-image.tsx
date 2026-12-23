// Link preview for a set in a bracket hosted on Smashy: a scoreboard (both players, the score, who
// won), the round and the event. A link-preview bot isn't signed in, so names come from the same
// guest-safe read as the page (players hidden from guests show as "Player"). Removed events and
// unknown sets get the generic card.
// Drawn in the frame of lib/ogCard.tsx. Next names the picture by a fingerprint of THIS file, so after a look
// change in ogCard, edit this note too (CARD_LOOK below) or Discord keeps showing its old copy.
// CARD_LOOK: 4 (the visual overhaul: a slanted plane in the section's color)
import { GAMES } from "@/lib/games";
import { bracketPlayers, loadEngineSets, toBracket } from "@/lib/hostedBracket";
import { getHostedEvent } from "@/lib/hostedEvents";
import { BRAND, clip, GAME_COLOR, lines, MUTED, NO_STORE, OG_SIZE, OG_TYPE, renderOg, ScoreRows, siteCard } from "@/lib/ogCard";
import { isUuid } from "@/lib/siteMeta";
import { scoreText } from "@/lib/brackets/score";
import { liveScore, type LiveState } from "@/lib/liveSet";
import { createGuestClient, hasSupabase } from "@/lib/supabase/guest";

export const alt = "A set on Smashy";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

/**
 * Everything the card shows, null for the generic card, or "failed" when a read failed (round 1257): then the
 * generic card isn't kept, so a slow database moment doesn't leave the link without its scoreboard for an hour.
 */
async function load(id: string) {
  try {
    // Always read as a guest, whoever asks: this image is cached and shown outside Smashy.
    const guest = createGuestClient();
    const { data: row, error } = await guest.from("hosted_sets").select("event_id, live").eq("id", id).maybeSingle();
    if (error) return "failed" as const;
    const event = row ? await getHostedEvent(row.event_id as string, guest) : null;
    if (!event || event.removed) return null;
    const [sets, players] = await Promise.all([loadEngineSets(event.id, guest), bracketPlayers(event.id, guest)]);
    const set = sets.find((s) => s.key === id);
    if (!set) return null;
    const shown = toBracket(event, sets, players, set.pool).rounds.flatMap((r) => r.sets).find((s) => s.id === id);
    const done = set.state === "done";
    const live = (row?.live as LiveState | null)?.games ? liveScore(row!.live as LiveState) : [0, 0];
    const rows = ([0, 1] as const).map((i) => ({
      name: clip(set.p[i].id ? (players.get(set.p[i].id!)?.tag ?? "Player") : (shown?.waitingOn[i] ?? "TBD"), 26),
      // While it's played, games won so far (the final score is only saved at the end).
      score: done ? scoreText(set.score[i], set.score[1 - i], "0") : set.state === "live" ? String(live[i]) : null,
      dim: done && set.winner !== i + 1,
    }));
    const state = set.state === "live" ? "Live" : set.state === "ready" ? "Up next" : done ? null : "Upcoming";
    return {
      label: [GAMES[event.game].short, state ?? "Set"].join(" · "),
      accent: GAME_COLOR[event.game] ?? BRAND,
      heading: `${shown?.roundLabel ?? `Set ${set.identifier ?? ""}`} · ${event.name}`,
      rows,
    };
  } catch {
    return "failed" as const;
  }
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = isUuid(id) && hasSupabase() ? await load(id) : null;
  if (card === "failed") return siteCard(NO_STORE);
  if (!card) return siteCard();
  return renderOg({
    label: card.label,
    accent: card.accent,
    section: "events",
    edge: 860,
    wide: true,
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <ScoreRows rows={card.rows} />
        <div style={{ ...lines(1), width: 700, fontSize: 36, color: MUTED }}>{clip(card.heading, 44)}</div>
      </div>
    ),
  });
}
