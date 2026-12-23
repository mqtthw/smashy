// Link preview for a season: its name, game, dates and the top 5, so a scene can post its standings
// anywhere. Read as a signed-out visitor: a teen in the top 5 shows as "A player". Taken-down seasons get
// the generic card.
// Drawn in the frame of lib/ogCard.tsx. Next names the picture by a fingerprint of THIS file, so after a look
// change in ogCard, edit this note too (CARD_LOOK below) or Discord keeps showing its old copy.
// CARD_LOOK: 4 (the visual overhaul: a slanted plane in the section's color)
import { GAMES } from "@/lib/games";
import { clip, GAME_COLOR, MUTED, NO_STORE, OG_SIZE, OG_TYPE, renderOg, siteCard, Standings, Title } from "@/lib/ogCard";
import { regionName } from "@/lib/regions";
import { getSeason, getSeasonEvents, getStandings } from "@/lib/seasons";

export const alt = "A scene's season standings on Smashy";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  // A slow database isn't "no such season" or "no standings yet": draw what we can and don't keep it (round 1257).
  const season = await getSeason((await params).id, { strict: true }).catch(() => undefined);
  if (season === undefined) return siteCard(NO_STORE);
  if (!season || season.removed) return siteCard();
  const rows = await getSeasonEvents(season.id, { strict: true })
    .then((events) => getStandings(season, events, null))
    .catch(() => null);
  const top = (rows ?? []).filter((r) => r.rank !== null).slice(0, 5);
  const dates = `${day(season.startsOn)} – ${day(season.endsOn)}`;
  const name = clip(season.name, 60);
  const edge = 640;

  return renderOg({
    label: `${GAMES[season.game].short} · Season`,
    accent: GAME_COLOR[season.game],
    section: "events",
    edge,
    cacheControl: rows ? undefined : NO_STORE,
    subject: top.length ? (
      <Standings edge={edge} rows={top.map((r) => ({ key: r.key, place: String(r.rank), first: r.rank === 1, name: clip(r.hidden ? "A player" : r.name, 24), note: String(r.points) }))} />
    ) : null,
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Title text={name} width={edge - 140} height={270} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 34, color: MUTED }}>
          {season.region ? <div style={{ display: "flex" }}>{regionName(season.region)}</div> : null}
          <div style={{ display: "flex" }}>{dates}</div>
          {rows && !top.length ? <div style={{ display: "flex" }}>Standings coming soon</div> : null}
        </div>
      </div>
    ),
  });
}
