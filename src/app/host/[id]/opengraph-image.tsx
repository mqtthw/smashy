// Link preview for an event hosted on Smashy: the name, game, date and time (in the event's time zone),
// online or in person, and how many have signed up. Read as a guest; hidden events get the generic card.
// The host isn't named on the card (a preview never reveals who a teen host is). Finished events show
// the Top 3 instead of the player count (read as a guest, so players hidden from guests stay hidden).
// Drawn in the frame of lib/ogCard.tsx. Next names the picture by a fingerprint of THIS file, so after a look
// change in ogCard, edit this note too (CARD_LOOK below) or Discord keeps showing its old copy.
// CARD_LOOK: 4 (the visual overhaul: a slanted plane in the section's color)
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenTeamCount } from "@/lib/hiddenTeams";
import { GAMES, isGameKey } from "@/lib/games";
import { BRAND, clip, DISPLAY, GAME_COLOR, lines, MUTED, NO_STORE, OG_SIZE, OG_TYPE, ON_TINT, renderOg, siteCard, Standings, Title, type StandingRow } from "@/lib/ogCard";
import { isUuid } from "@/lib/siteMeta";
import { createGuestClient, hasSupabase } from "@/lib/supabase/guest";

export const alt = "An event on Smashy";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

type Row = {
  name: string;
  game: string;
  online: boolean;
  location: string | null;
  starts_at: string;
  timezone: string;
  status: string;
  removed_at: string | null;
  entrant_cap: number;
  team_size?: number | null;
  entrants: { count: number }[]; guests?: { count: number }[];
};

const inFuture = (iso: string) => Date.parse(iso) > Date.now();
const STATUS: Record<string, string> = { open: "Sign-ups open", closed: "Sign-ups closed", in_progress: "Live now", completed: "Results", canceled: "Canceled" };

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id) || !hasSupabase()) return siteCard();
  const { data, error } = await createGuestClient()
    .from("hosted_events")
    .select("name, game, online, location, starts_at, timezone, status, removed_at, entrant_cap, team_size, entrants:hosted_entrants ( count ), guests:hosted_guests ( count )")
    .eq("id", id)
    .maybeSingle();
  if (error) return siteCard(NO_STORE); // a busy database isn't "no such event": don't keep this card (round 634)
  const e = data as unknown as Row | null;
  if (!e || e.removed_at) return siteCard();

  const game = isGameKey(e.game) ? e.game : null;
  // The date in pieces, in the event's time zone: "JAN", "18" and "Thu" stand big on the plane, the time in the text.
  const at = new Date(e.starts_at);
  const part = (options: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: e.timezone, ...options }).format(at);
    } catch {
      return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(at);
    }
  };
  const time = part({ hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  // Members plus walk-ins (players the TO added by name), as the event page counts them.
  const players = (e.entrants?.[0]?.count ?? 0) + (e.guests?.[0]?.count ?? 0) + (await hiddenTeamCount(id).catch(() => 0));
  const podium = e.status === "completed" ? await topThree(id) : [];
  const status = STATUS[e.status] ?? "Event";
  const open = e.status === "open" && inFuture(e.starts_at);
  const count = `${players} / ${e.entrant_cap} ${e.team_size === 2 ? "teams" : "players"}`;
  const edge = podium.length ? 640 : 760;
  const name = clip(e.name, 70);
  return renderOg({
    label: [game ? GAMES[game].short : null, e.online ? "Online" : "In person", open ? "Sign-ups open" : status].filter(Boolean).join(" · "),
    accent: game ? GAME_COLOR[game] : BRAND,
    section: "events",
    edge,
    subject: podium.length ? (
      <Standings rows={podium} edge={edge} />
    ) : (
      <div style={{ ...DISPLAY, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ display: "flex", fontSize: 88, lineHeight: 1 }}>{part({ month: "short" })}</div>
        <div style={{ display: "flex", fontSize: 240, lineHeight: 0.95 }}>{part({ day: "numeric" })}</div>
        <div style={{ display: "flex", fontSize: 52, lineHeight: 1.2, color: ON_TINT }}>{part({ weekday: "long" })}</div>
      </div>
    ),
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Title text={name} width={edge - 140} height={255} />
        {podium.length ? (
          <div style={{ display: "flex", fontSize: 38, color: MUTED }}>{part({ month: "short", day: "numeric", year: "numeric" })}</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", fontSize: 42, fontWeight: 700 }}>{time}</div>
            <div style={{ ...lines(1), fontSize: 36, color: MUTED }}>{clip([e.online ? null : e.location, count].filter(Boolean).join(" · "), 34)}</div>
          </div>
        )}
      </div>
    ),
  });
}

const PLACES = ["1st", "2nd", "3rd"];

/** The top three from saved placements (ties share a place; at most 4 names). */
async function topThree(eventId: string): Promise<StandingRow[]> {
  const db = createGuestClient();
  // Members and walk-ins (players the TO added by name, and doubles teams) both place.
  const [{ data }, { data: guests }, { data: hiddenTeams }] = await Promise.all([
    db
      .from("hosted_entrants")
      .select("placement, profile:profiles!hosted_entrants_user_id_fkey ( tag )")
      .eq("event_id", eventId)
      .gte("placement", 1)
      .lte("placement", 3)
      .order("placement", { ascending: true })
      .limit(4),
    db.from("hosted_guests").select("tag, placement").eq("event_id", eventId).gte("placement", 1).lte("placement", 3).order("placement", { ascending: true }).limit(4),
    // Teams with a teen are hidden from visitors: their places only, never their names.
    createAdminClient().from("hosted_guests").select("placement").eq("event_id", eventId).eq("members_only", true).gte("placement", 1).lte("placement", 3).limit(4),
  ]);
  // A hidden member (a teen) or hidden team keeps their place, unnamed, so the podium has no gap.
  const placed = [
    ...((data ?? []) as unknown as { placement: number; profile: { tag: string } | null }[]).map((r) => ({ placement: r.placement, tag: r.profile?.tag ?? "Hidden player" })),
    ...((guests ?? []) as { placement: number; tag: string }[]),
    ...((hiddenTeams ?? []) as { placement: number }[]).map((g) => ({ placement: g.placement, tag: "Hidden player" })),
  ];
  return placed
    .sort((a, b) => a.placement - b.placement)
    .slice(0, 4)
    .map((r, i) => ({ key: String(i), place: PLACES[r.placement - 1], first: r.placement === 1, name: clip(r.tag, 24) }));
}
