// A ranking's first eight as a picture to post, and the preview when a Rankings link is shared (round 1693). The same
// lists, filters and rules as the page (lib/rankingQuery.ts); players hiding their stats are left out.
import { characterName } from "@/lib/characters";
import { GAMES } from "@/lib/games";
import { isLang, localeFor, translate, type Lang, type MessageKey, type Values } from "@/lib/i18n/core";
import { rankAt, majorResults } from "@/lib/majorRankings";
import { pastRatings, playerMains, ratingBoard } from "@/lib/majorRatings";
import { clip, GAME_COLOR, lines, MUTED, renderOg, Standings, Title } from "@/lib/ogCard";
import { playersHidingStats } from "@/lib/playerStats";
import { monthName, onlyCharacter, readRankQuery, type RankQuery } from "@/lib/rankingQuery";

const ROWS = 8;
const none = (status: 404 | 503) => new Response("There's no picture for this ranking.", { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

type Row = { rank: number; playerId: string; name: string; value: number };

/** The list asked for, best first; null when there's no such list. Throws when it can't be read. */
async function listFor(q: RankQuery): Promise<Row[] | null> {
  if (q.view === "points") {
    const [results, mains] = await Promise.all([majorResults(q.game), q.char ? playerMains(q.game) : {} as Record<string, string[]>]);
    return onlyCharacter(rankAt(results, new Date().toISOString()), (r) => mains[r.playerId], q.char).map((r) => ({ ...r, value: r.points }));
  }
  const board = await ratingBoard(q.game);
  if (q.asOf && !board.pastMonths.includes(q.asOf)) return null;
  const list = q.asOf ? await pastRatings(q.game, q.asOf) : board.list;
  return list && onlyCharacter<{ rank: number; playerId: string; name: string; rating: number; chars?: string[] }>(list, (r) => r.chars, q.char).map((r) => ({ ...r, value: r.rating }));
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const langParam = params.get("lang");
  const lang: Lang = isLang(langParam) ? langParam : "en";
  const tr = (key: MessageKey, values?: Values) => translate(lang, key, values);
  const q = readRankQuery((k) => params.get(k));
  let rows: Row[];
  try {
    const list = await listFor(q);
    if (!list) return none(404);
    const top = list.slice(0, ROWS * 3);
    const hidden = await playersHidingStats(top.map((r) => r.playerId));
    rows = top.filter((r) => !hidden.has(r.playerId)).slice(0, ROWS);
  } catch {
    return none(503);
  }
  if (!rows.length) return none(404);
  const edge = 560;
  const character = characterName(q.game, q.char);
  const title = tr(q.view === "rating" ? "history.rank.ratingTitle" : "history.rank.title", { game: GAMES[q.game].short });
  const when = q.asOf ? monthName(q.asOf, localeFor(lang)) : new Intl.DateTimeFormat(localeFor(lang), { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date());
  const image = await renderOg({
    accent: GAME_COLOR[q.game],
    label: tr("history.rank.pictureLabel"),
    section: "history",
    edge,
    subject: <Standings edge={edge} rows={rows.map((r) => ({ key: r.playerId, place: String(r.rank), first: r.rank === 1, name: clip(r.name, 22), note: r.value.toLocaleString(localeFor(lang)) }))} />,
    children: (
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Title text={title} width={edge - 140} height={225} max={72} display />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 34, color: MUTED }}>
          {character ? <div style={lines(1)}>{character}</div> : null}
          <div style={{ display: "flex" }}>{when}</div>
        </div>
      </div>
    ),
    // The lists change once a day.
    cacheControl: "public, max-age=3600, s-maxage=43200, stale-while-revalidate=86400",
  });
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
