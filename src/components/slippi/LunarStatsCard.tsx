"use client";
// A player's Melee stats from Lunar Melee by Slippi connect code (round 1525, lib/lunarProfile.ts): the record, a few
// numbers, the most-played fighters, stages and opponents, and a link to watch their games in Smashy's player. On a
// player page (their own Slippi code) and on Replay Stats (any code typed in). The browser asks Lunar itself, and on a
// player page only once the card is scrolled near, so it costs Smashy nothing.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import { useLang, useT } from "@/lib/i18n/client";
import { fetchLunarProfile, normalizeConnectCode, type LunarProfile, type Record3 } from "@/lib/lunarProfile";
import { LunarCredit } from "./LunarGames";
import { num, pct, TallyList, Tile } from "./ReplayParts";

type State = { code: string; profile: LunarProfile | null } | { code: string; failed: true } | null;

const tally = (r: Record3) => ({ games: r.games, wins: r.wins, losses: r.decided - r.wins });

/** The card for `code`. `quiet`: show nothing at all unless Lunar has games for it (player pages). */
export default function LunarStatsCard({ code, quiet = false }: { code: string; quiet?: boolean }) {
  const t = useT();
  const lang = useLang();
  const spot = useRef<HTMLElement>(null);
  const [near, setNear] = useState(!quiet);
  useEffect(() => {
    const el = spot.current;
    if (!el || near) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  const [got, setGot] = useState<State>(null);
  useEffect(() => {
    if (!near) return;
    let live = true;
    fetchLunarProfile(code).then(
      (profile) => live && setGot({ code, profile }),
      () => live && setGot({ code, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [near, code]);

  const now = got?.code === code ? got : null;
  const p = now && "profile" in now ? now.profile : null;
  const year = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(lang, { year: "numeric", month: "short" }) : null);

  if (quiet && !p) return <section ref={spot} aria-hidden="true" />;

  return (
    <section ref={spot} aria-labelledby="lunar-stats" className="card flex flex-col gap-4 p-4">
      <h2 id="lunar-stats" className="font-bold">{t("play.lunarStats.title", { code })}</h2>
      {!now ? (
        <p className="text-sm text-muted" role="status">{t("play.watch.browse.loading")}</p>
      ) : "failed" in now ? (
        <p className="text-sm text-muted" role="status">{t("play.watch.browse.failed")}</p>
      ) : !p ? (
        <p className="text-sm text-muted" role="status">{t("play.lunarStats.none", { code })}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-display font-bold tabular-nums">
              {p.wins.toLocaleString(lang)}–{(p.decided - p.wins).toLocaleString(lang)}
            </span>
            <span className="text-muted">
              {[t("play.replays.played", { n: p.games }), p.firstPlayed && p.lastPlayed ? t("play.lunarStats.span", { from: year(p.firstPlayed)!, to: year(p.lastPlayed)! }) : null]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          {p.characters.length > 0 && (
            <ul className="flex flex-wrap gap-3" aria-label={t("play.replays.card.characters")}>
              {p.characters.map((c) => (
                <li key={c.key} className="flex items-center gap-1.5 text-sm">
                  <CharacterIcon game="melee" character={c.key} size={22} />
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-meta text-muted">{t("play.replays.games", { n: c.games })}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="figs figs-3">
            <Tile label={t("play.replays.opk")} value={num(p.openingsPerKill)} hint={t("play.replays.opkHint")} />
            <Tile label={t("play.replays.neutral")} value={pct(p.neutralWinRate)} hint={t("play.replays.neutralHint")} />
            <Tile label={t("play.replays.lcancel")} value={pct(p.lCancelRate)} hint={t("play.replays.lcancelHint")} />
          </div>
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <TallyList title={t("play.replays.stages")} rows={p.stages.map((s) => ({ ...tally(s), name: s.name }))} />
            <TallyList title={t("play.lunarStats.opponents")} rows={p.opponents.map((o) => ({ ...tally(o), name: o.name ? `${o.name} (${o.code})` : o.code }))} />
          </div>
          <Link href={`/replays/watch?player=${encodeURIComponent(p.code)}#lunar-browse`} className="self-start btn btn-sm btn-outline">
            <span aria-hidden="true"><Icon name="triangleRight" /></span> {t("play.lunarStats.watch")}
          </Link>
        </>
      )}
      <p className="text-meta text-muted">
        {t("play.lunarStats.note")} <LunarCredit />
      </p>
    </section>
  );
}

/** Replay Stats' box: type a connect code, see that player's stats from Lunar. */
export function LunarLookup() {
  const t = useT();
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  return (
    <section aria-labelledby="lunar-lookup" className="flex flex-col gap-3">
      <div className="card flex flex-col gap-2 p-4">
        <h2 id="lunar-lookup" className="font-bold">{t("play.lunarStats.lookupTitle")}</h2>
        <p className="text-sm text-muted">{t("play.lunarStats.lookupHint")}</p>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const c = normalizeConnectCode(typed);
            setBad(!c);
            setCode(c);
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">{t("play.lunarStats.codeLabel")}</span>
            <input type="text" className="field w-full" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("play.lunarStats.codeLabel")} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} />
          </label>
          <button type="submit" className="btn btn-md btn-primary" disabled={!typed.trim()}>{t("play.lunarStats.lookUp")}</button>
        </form>
        {bad && <p className="text-sm text-danger" role="alert">{t("play.lunarStats.badCode")}</p>}
      </div>
      {code && <LunarStatsCard key={code} code={code} />}
    </section>
  );
}
