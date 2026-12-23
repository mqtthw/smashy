// The results picture of a finished bracket (start.gg or parry.gg, weeklies and majors alike): the
// event's name, date and Top 8, made for posting on X, Discord or Instagram. The same look as a
// Smashy event's (/host/<id>/top8.png). Places come from start.gg's own standings when it has them,
// otherwise from the finished bracket itself (bracketStandings; ?group= picks the final bracket).
import { GAMES } from "@/lib/games";
import { getBracket, isSource } from "@/lib/brackets";
import { bracketStandings } from "@/lib/brackets/podium";
import { getStartggTop8, type StartggTop8 } from "@/lib/brackets/startgg";
import { BRAND, clip, GAME_COLOR, lines, MUTED, renderOg, Standings, Title } from "@/lib/ogCard";
import { graphicRows, } from "@/lib/top8";
import { isLang, localeFor, translate, type Lang, type MessageKey, type Values } from "@/lib/i18n/core";
import { ordinalFor } from "@/lib/i18n/ordinal";

const none = () => new Response("There's no results graphic for this event (it isn't finished, or it doesn't exist).", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(request: Request, { params }: { params: Promise<{ source: string; eventId: string }> }) {
  const { source, eventId } = await params;
  const langParam = new URL(request.url).searchParams.get("lang");
  const lang: Lang = isLang(langParam) ? langParam : "en";
  const tr = (key: MessageKey, values?: Values) => translate(lang, key, values);
  if (!isSource(source)) return none();
  const id = decodeURIComponent(eventId);
  const group = new URL(request.url).searchParams.get("group");

  let e: StartggTop8 | null = source === "startgg" ? await getStartggTop8(id).catch(() => null) : null;
  if (!e) {
    // No standings from the site (parry.gg, or a start.gg event it hasn't closed): the bracket's own.
    const b = await getBracket(source, id, group).catch(() => null);
    const places = b ? bracketStandings(b, 12) : null;
    if (!b || !places) return none();
    const players = new Set(b.rounds.flatMap((r) => r.sets.flatMap((x) => x.players.filter((pl) => !!pl).map((pl) => pl!.entrantId))));
    e = {
      eventName: b.event.eventName,
      tournamentName: b.event.tournamentName,
      startAt: b.event.startAt ?? null,
      timezone: b.event.timezone ?? null,
      entrants: b.event.groups.length > 1 ? 0 : players.size, // one phase of several (pools, then a Top 8) isn't the event's size: left off
      game: b.event.game,
      teams: false,
      standings: places.map((r) => ({ placement: r.place, tag: r.player.name, prefix: r.player.prefix })),
      nodes: [],
    };
  }
  const rows = graphicRows(e.standings, 8, tr("event.pic.hidden"), (n) => ordinalFor(lang, n));
  if (!rows.length) return none();

  const accent = e.game ? GAME_COLOR[e.game] : BRAND;
  let when = "";
  if (e.startAt) {
    try {
      when = new Intl.DateTimeFormat(localeFor(lang), { timeZone: e.timezone ?? "UTC", month: "short", day: "numeric", year: "numeric" }).format(new Date(e.startAt * 1000));
    } catch {
      when = new Date(e.startAt * 1000).toDateString();
    }
  }
  // "Genesis X4" over "Melee Singles": the tournament is the big name, the event the small one.
  const title = e.tournamentName || e.eventName;
  const edge = 610;
  const image = await renderOg({
    label: [e.game ? GAMES[e.game].short : null, tr("event.pic.top", { n: rows.length })].filter(Boolean).join(" · "),
    accent,
    section: "events",
    edge,
    subject: <Standings edge={edge} rows={rows.map((r, i) => ({ key: String(i), place: r.label, first: r.place === 1, name: clip(r.tag, 24) }))} />,
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Title text={clip(title, 64)} width={edge - 140} height={225} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 34, color: MUTED }}>
          {e.tournamentName ? <div style={lines(2)}>{clip(e.eventName, 40)}</div> : null}
          {when ? <div style={{ display: "flex" }}>{when}</div> : null}
          {e.entrants ? <div style={{ display: "flex" }}>{tr(e.teams ? "event.pic.teams" : "event.pic.players", { n: e.entrants })}</div> : null}
        </div>
      </div>
    ),
  });
  // start.gg results can still be corrected for a while after an event: minutes, not hours.
  image.headers.set("Cache-Control", "public, max-age=300, s-maxage=1800, stale-while-revalidate=3600");
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
