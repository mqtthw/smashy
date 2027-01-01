// A major's "Who to watch" as a picture to post (round 1699): one bracket's best-rated entrants, in the same look as the
// Top 8 pictures (/brackets/…/top8.png). `?event=` is the bracket; without it, the biggest. Nobody who hides their stats.
import { formatEventDate } from "@/lib/format";
import { GAMES } from "@/lib/games";
import { isLang, translate, type Lang } from "@/lib/i18n/core";
import { getMajor } from "@/lib/majors";
import { watchLists } from "@/lib/majorWatch";
import { bracketLabel } from "@/lib/bracketLabel";
import { clip, GAME_COLOR, lines, MUTED, renderOg, Standings, Title } from "@/lib/ogCard";
import { SHOWN_TO_WATCH } from "@/lib/watchPick";

const none = () => new Response("There's no picture for this event.", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const query = new URL(request.url).searchParams;
  const langParam = query.get("lang");
  const lang: Lang = isLang(langParam) ? langParam : "en";
  const major = await getMajor(slug).catch(() => null);
  const lists = major ? await watchLists(slug).catch(() => []) : [];
  const list = query.has("event") ? lists.find((l) => l.event.id === query.get("event")) : lists[0];
  if (!major || !list) return none();
  const { game } = list.event;
  const edge = 610;
  const image = await renderOg({
    label: `${GAMES[game].short} · ${translate(lang, "browse.watch.title")}`,
    accent: GAME_COLOR[game],
    section: "events",
    edge,
    subject: <Standings edge={edge} rows={list.top.slice(0, SHOWN_TO_WATCH).map((p, i) => ({ key: p.playerId, place: String(i + 1), first: i === 0, name: clip(p.name, 24) }))} />,
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Title text={clip(major.name, 64)} width={edge - 140} height={225} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 34, color: MUTED }}>
          <div style={lines(2)}>{clip(bracketLabel(list.event.name, game), 40)}</div>
          <div style={{ display: "flex" }}>{formatEventDate(Date.parse(major.startAt) / 1000, major.timezone, lang)}</div>
          <div style={{ display: "flex" }}>{translate(lang, "browse.watch.by")}</div>
        </div>
      </div>
    ),
  });
  // Sign-ups and ratings move slowly; someone who hides their stats should be gone within the hour.
  image.headers.set("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=3600");
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
