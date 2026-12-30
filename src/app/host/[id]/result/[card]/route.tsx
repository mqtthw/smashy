// One player's result picture for a finished event hosted on Smashy: "3rd of 24" with their tag,
// the event and the date, made for posting on X, Discord or Instagram. The address ends in the
// player's handle: /host/<event>/result/<handle>.png. Built from what a signed-out visitor can see,
// whoever asks: a player hidden from guests or someone who didn't place has no picture (404).
// A walk-in or a team has its entry's id instead of a handle (round 1686): the event's page and its
// Top 8 graphic already show visitors that name. Same look as the event's Top 8 graphic (top8.png).
import { hiddenTeamCount } from "@/lib/hiddenTeams";
import { GAMES, isGameKey } from "@/lib/games";
import { HANDLE_RE } from "@/lib/handles";
import { BRAND, clip, DISPLAY, fitBox, fitWidth, GAME_COLOR, lines, MUTED, ON_TINT, oneLine, renderOg } from "@/lib/ogCard";
import { isUuid } from "@/lib/siteMeta";
import { createGuestClient, hasSupabase } from "@/lib/supabase/guest";
import { isLang, localeFor, translate, type Lang, type MessageKey, type Values } from "@/lib/i18n/core";
import { ordinalFor } from "@/lib/i18n/ordinal";

type EventRow = { name: string; game: string; starts_at: string; timezone: string; status: string; removed_at: string | null; entrants: { count: number }[]; guests?: { count: number }[] };

const none = () => new Response("There's no result picture here (the event isn't finished, or this player has no public result in it).", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(request: Request, { params }: RouteContext<"/host/[id]/result/[card]">) {
  const { id, card } = await params;
  // The picture's language: ?lang= on the link (the event page adds the TO's or player's own), else English.
  const langParam = new URL(request.url).searchParams.get("lang");
  const lang: Lang = isLang(langParam) ? langParam : "en";
  const tr = (key: MessageKey, values?: Values) => translate(lang, key, values);

  const handle = card.endsWith(".png") ? card.slice(0, -4).toLowerCase() : "";
  const entryId = isUuid(handle) ? handle : null;
  if (!isUuid(id) || (!entryId && !HANDLE_RE.test(handle)) || !hasSupabase()) return none();
  const db = createGuestClient();
  const [{ data: eventData }, { data: profile }] = await Promise.all([
    db.from("hosted_events").select("name, game, starts_at, timezone, status, removed_at, entrants:hosted_entrants ( count ), guests:hosted_guests ( count )").eq("id", id).maybeSingle(),
    entryId ? db.from("hosted_guests").select("id, tag, placement").eq("event_id", id).eq("id", entryId).maybeSingle() : db.from("profiles").select("id, tag").eq("handle", handle).maybeSingle(),
  ]);
  const e = eventData as unknown as EventRow | null;
  const player = profile as { id: string; tag: string; placement?: number | null } | null;
  if (!e || e.removed_at || e.status !== "completed" || !player) return none();
  const { data: entrant } = entryId ? { data: player } : await db.from("hosted_entrants").select("placement").eq("event_id", id).eq("user_id", player.id).maybeSingle();
  let place = (entrant as { placement?: number | null } | null)?.placement ?? null;
  let teamName: string | null = null;
  if (!place && !entryId) {
    // Doubles: the place is the team's. Read as a visitor too, so a team with a teen (hidden from
    // visitors) has no picture, the same as a hidden player.
    const { data: mine } = await db.from("hosted_team_members").select("team:hosted_guests!inner ( tag, placement, event_id )").eq("user_id", player.id).eq("team.event_id", id).maybeSingle();
    const team = (mine as unknown as { team: { tag: string; placement: number | null } } | null)?.team;
    if (team?.placement) {
      place = team.placement;
      teamName = team.tag;
    }
  }
  if (!place || place < 1) return none();

  const game = isGameKey(e.game) ? e.game : null;
  const accent = game ? GAME_COLOR[game] : BRAND;
  let when = "";
  try {
    when = new Intl.DateTimeFormat(localeFor(lang), { timeZone: e.timezone, month: "short", day: "numeric", year: "numeric" }).format(new Date(e.starts_at));
  } catch {
    when = new Date(e.starts_at).toDateString();
  }
  // Members plus walk-ins (players the TO added by name), as the event page counts them.
  const players = (e.entrants?.[0]?.count ?? 0) + (e.guests?.[0]?.count ?? 0) + (await hiddenTeamCount(id).catch(() => 0));

  const name = clip(teamName ?? player.tag, 30);
  const placeText = ordinalFor(lang, place);
  const image = await renderOg({
    label: [game ? GAMES[game].short : null, tr("event.pic.result")].filter(Boolean).join(" · "),
    accent,
    section: "events",
    edge: 740,
    subject: (
      <div style={{ ...DISPLAY, textTransform: "none", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ display: "flex", fontSize: fitWidth(placeText, 330, 210, 90), lineHeight: 1, color: place === 1 ? BRAND : "#ffffff" }}>{placeText}</div>
        {players >= place && <div style={{ display: "flex", fontSize: 58, color: ON_TINT }}>{tr("event.pic.of", { n: players })}</div>}
      </div>
    ),
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        {/* Sized by how wide the tag is (WWWW is far wider than iiii), cut off with "…" if still too wide. */}
        <div style={{ ...oneLine, fontWeight: 700, fontSize: fitWidth(name, 580, 130, 40), lineHeight: 1.1 }}>{name}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ ...lines(2), fontSize: fitBox(clip(e.name, 60), 580, 110, 44, 34), lineHeight: 1.2 }}>{clip(e.name, 60)}</div>
          <div style={{ display: "flex", fontSize: 34, color: MUTED }}>{when}</div>
        </div>
      </div>
    ),
  });
  // A TO can still correct a result after the bracket ends: keep copies for minutes, not the hour
  // that link previews get. Not for search engines.
  image.headers.set("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=600");
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
