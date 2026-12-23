"use client";
// Browse Lunar Melee's replays under Smashy's replay player (round 1127, lib/lunarBrowse.ts): its tournaments, newest
// first or searched by name, or a player found by tag or connect code; then their games, 30 at a time. Picking a game
// opens it in the player above (the address gets ?lunar=, which LunarLoader reads), and the page goes back up to it.
// The browser asks Lunar itself, and only once the panel is scrolled near: a visitor who only drops in their own file
// never asks Lunar anything.
import Icon from "@/components/ui/Icon";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import { useLang, useT } from "@/lib/i18n/client";
import { lunarWatchPath } from "@/lib/lunar";
import {
  askLunar,
  gamesUrl,
  isConnectCode,
  parseLunarGames,
  parseLunarPlayers,
  parseLunarTournaments,
  playersUrl,
  tournamentsUrl,
  type LunarGameRow,
  type LunarGamesOf,
  type LunarPlayer,
  type LunarSide,
  type LunarTournament,
} from "@/lib/lunarBrowse";
import { LunarCredit } from "./LunarGames";

type Tab = "tournaments" | "players";
/** What's open: a list (tournaments or players), or the games of one tournament or player. */
type Open = { of: LunarGamesOf; title: string } | null;

/** A value that follows `value` once it has stopped changing for `ms` (so a search waits for a pause in typing). */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

const FAILED = Symbol("failed");

/**
 * Pages of a list from Lunar, the first one at once and more on asking. `urlFor` null: nothing is asked. `key` names
 * what's listed: a new key starts again from its first page. Answers come from askLunar, which keeps them.
 */
function usePages<T>(urlFor: ((page: number) => string | null) | null, key: string, read: (json: unknown) => { rows: T[]; pages: number | null }) {
  const [wanted, setWanted] = useState({ key, page: 1 });
  const page = wanted.key === key ? wanted.page : 1;
  const urls = urlFor ? Array.from({ length: page }, (_, i) => urlFor(i + 1)).filter((u): u is string => !!u) : [];
  const joined = urls.join(" ");
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  useEffect(() => {
    if (!joined) return;
    let live = true;
    for (const u of joined.split(" ")) {
      askLunar(u).then(
        (json) => live && setAnswers((a) => (a[u] === json ? a : { ...a, [u]: json })),
        () => live && setAnswers((a) => ({ ...a, [u]: FAILED })),
      );
    }
    return () => {
      live = false;
    };
  }, [joined]);
  const rows: T[] = [];
  let pages: number | null = null;
  let busy = false;
  let failed = false;
  for (const u of urls) {
    const got = answers[u];
    if (got === undefined) busy = true;
    else if (got === FAILED) failed = true;
    else {
      const r = read(got);
      rows.push(...r.rows);
      pages = r.pages;
    }
  }
  const more = !busy && !failed && pages !== null && page < pages ? () => setWanted({ key, page: page + 1 }) : null;
  return { rows, busy, failed, more };
}

export default function LunarBrowser() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const search = useSearchParams();
  const playing = search.get("lunar");
  // ?player=MANG%230 (round 1525, from a player's Lunar stats): open with that player's games.
  const [askedFor] = useState(() => {
    const p = search.get("player");
    return isConnectCode(p) ? p : null;
  });
  const [tab, setTab] = useState<Tab>(askedFor ? "players" : "tournaments");
  const [typed, setTyped] = useState("");
  const q = useSettled(typed.trim(), 450);
  const [open, setOpen] = useState<Open>(askedFor ? { of: { player: askedFor }, title: askedFor } : null);
  // Nothing is asked of Lunar until the panel is near the screen.
  const spot = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = spot.current;
    if (!el || near) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  const tournaments = usePages<LunarTournament>(
    near && tab === "tournaments" && !open ? (page) => tournamentsUrl(q, page) : null,
    `t:${q}`,
    (json) => {
      const r = parseLunarTournaments(json);
      return { rows: r.tournaments, pages: r.pages };
    },
  );
  const playerQ = q.length >= 2 ? q : "";
  const [players, setPlayers] = useState<{ q: string; rows: LunarPlayer[]; failed: boolean } | null>(null);
  useEffect(() => {
    if (!near || tab !== "players" || open || !playerQ) return;
    let live = true;
    askLunar(playersUrl(playerQ)).then(
      (json) => live && setPlayers({ q: playerQ, rows: parseLunarPlayers(json), failed: false }),
      () => live && setPlayers({ q: playerQ, rows: [], failed: true }),
    );
    return () => {
      live = false;
    };
  }, [near, tab, open, playerQ]);
  const games = usePages<LunarGameRow>(
    open ? (page) => gamesUrl(open.of, page) : null,
    open ? JSON.stringify(open.of) : "",
    (json) => {
      const r = parseLunarGames(json);
      return { rows: r.games, pages: r.pages };
    },
  );

  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(lang, { year: "numeric", month: "short", day: "numeric" }) : null);
  const watch = (g: LunarGameRow) => {
    router.push(lunarWatchPath(g.replayId, g.setId), { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const side = (s: LunarSide) => (
    <span className="flex min-w-0 items-center gap-1">
      {s.character && <CharacterIcon game="melee" character={s.character} size={18} />}
      <span className="truncate">{s.name ?? s.characterName ?? "?"}</span>
    </span>
  );
  const pick = (next: Tab) => {
    setTab(next);
    setTyped("");
    setOpen(null);
  };

  return (
    <section ref={spot} aria-labelledby="lunar-browse" className="card flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-1">
        <h2 id="lunar-browse" className="font-bold">{t("play.watch.browse.title")}</h2>
        <p className="text-meta text-muted">
          {t("play.watch.browse.intro")} <LunarCredit />
        </p>
      </div>

      {open ? (
        <>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setOpen(null)}>
              <Icon name="arrowLeft" /> {t("play.watch.browse.back")}
            </button>
            <p className="min-w-0 truncate font-semibold">{open.title}</p>
          </div>
          <ul className="flex flex-col divide-y divide-line">
            {games.rows.map((g) => (
              <li key={g.replayId}>
                <button
                  type="button"
                  onClick={() => watch(g)}
                  aria-current={g.replayId === playing ? "true" : undefined}
                  className="flex w-full items-center gap-3 px-1 py-2 text-left text-sm hover:bg-surface aria-[current=true]:bg-surface"
                >
                  <span aria-hidden="true" className="shrink-0 text-brand"><Icon name="triangleRight" /></span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                      {side(g.sides[0])}
                      <span className="shrink-0 text-muted">vs</span>
                      {side(g.sides[1])}
                    </span>
                    <span className="truncate text-meta text-muted">
                      {[
                        "player" in open.of ? (g.source === "netplay" ? t("play.watch.browse.netplay") : g.tournament) : null,
                        g.setGame ? t("play.watch.lunar.game", { n: g.setGame }) : null,
                        g.stage,
                        day(g.startAt),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <ListFoot busy={games.busy} failed={games.failed} empty={!games.busy && !games.failed && !games.rows.length} more={games.more} emptyText={t("play.watch.browse.noGames")} />
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("play.watch.browse.by")}>
            <button type="button" className="chip py-1" aria-pressed={tab === "tournaments"} onClick={() => pick("tournaments")}>
              {t("play.watch.browse.tournaments")}
            </button>
            <button type="button" className="chip py-1" aria-pressed={tab === "players"} onClick={() => pick("players")}>
              {t("play.watch.browse.players")}
            </button>
          </div>
          <label className="flex flex-col gap-1">
            <span className="sr-only">{tab === "tournaments" ? t("play.watch.browse.findTournament") : t("play.watch.browse.findPlayer")}</span>
            <input
              type="search"
              className="field"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={tab === "tournaments" ? t("play.watch.browse.findTournament") : t("play.watch.browse.findPlayer")}
              autoComplete="off"
            />
          </label>

          {tab === "tournaments" ? (
            <>
              {!q && <p className="text-meta font-bold uppercase text-muted">{t("play.watch.browse.recent")}</p>}
              <ul className="flex flex-col divide-y divide-line">
                {tournaments.rows.map((tm) => (
                  <li key={tm.key}>
                    <button type="button" onClick={() => setOpen({ of: { tournament: tm.key }, title: tm.name })} className="flex w-full items-center gap-3 px-1 py-2 text-left text-sm hover:bg-surface">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{tm.name}</span>
                        <span className="block truncate text-meta text-muted">{[tm.location, day(tm.lastAt)].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="shrink-0 text-meta text-muted tabular-nums">{t("play.watch.browse.games", { n: tm.games.toLocaleString(lang) })}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <ListFoot busy={tournaments.busy} failed={tournaments.failed} empty={near && !tournaments.busy && !tournaments.failed && !tournaments.rows.length} more={tournaments.more} emptyText={t("play.watch.browse.noTournaments")} />
            </>
          ) : !playerQ ? (
            <p className="text-meta text-muted">{t("play.watch.browse.playerHint")}</p>
          ) : (
            <>
              <ul className="flex flex-col divide-y divide-line">
                {(players?.q === playerQ ? players.rows : []).map((p) => (
                  <li key={p.code}>
                    <button type="button" onClick={() => setOpen({ of: { player: p.code }, title: p.name ? `${p.name} (${p.code})` : p.code })} className="flex w-full items-center gap-3 px-1 py-2 text-left text-sm hover:bg-surface">
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-semibold">{p.name ?? p.code}</span> {p.name && <span className="text-muted">{p.code}</span>}
                      </span>
                      {p.games !== null && <span className="shrink-0 text-meta text-muted tabular-nums">{t("play.watch.browse.games", { n: p.games.toLocaleString(lang) })}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              <ListFoot
                busy={players?.q !== playerQ}
                failed={players?.q === playerQ && players.failed}
                empty={players?.q === playerQ && !players.failed && !players.rows.length}
                more={null}
                emptyText={t("play.watch.browse.noPlayers")}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}

function ListFoot({ busy, failed, empty, more, emptyText }: { busy: boolean; failed: boolean; empty: boolean; more: (() => void) | null; emptyText: string }) {
  const t = useT();
  if (busy) return <p className="text-meta text-muted" role="status">{t("play.watch.browse.loading")}</p>;
  if (failed) return <p className="text-meta text-danger" role="alert">{t("play.watch.browse.failed")}</p>;
  if (empty) return <p className="text-meta text-muted">{emptyText}</p>;
  if (more)
    return (
      <button type="button" className="btn btn-sm btn-outline self-start" onClick={more}>
        {t("play.watch.browse.more")}
      </button>
    );
  return null;
}
