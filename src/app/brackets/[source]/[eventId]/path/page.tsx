// A player's path through a start.gg or parry.gg bracket (round 1075, docs/luckystats-parity-plan.md #14; Lucky Stats'
// Bracket Path Projections): their sets so far, then who the seeds say they'd face, round by round, with each opponent's
// seed and, where both are known, their record against each other at majors (Smash history). Projections follow the
// seeds (lib/brackets/projected.ts); they're not predictions of who will win. Round 1086: sets still to play show the
// chance to win from both players' ratings from majors (lib/majorRatings.ts), when both have a sure enough one.
import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import LoadFailed from "@/components/brackets/LoadFailed";
import Hint from "@/components/ui/Hint";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { getBracket, isSource } from "@/lib/brackets";
import { entrantsBySeed, pathOf } from "@/lib/brackets/commentary";
import { projectBracket } from "@/lib/brackets/projected";
import { getStartggPlayerIds } from "@/lib/brackets/startgg";
import { SOURCE_NAMES, bracketPath, type SetPlayer } from "@/lib/brackets/types";
import { localRound } from "@/lib/i18n/rounds";
import { getT } from "@/lib/i18n/server";
import { getMajorHeadToHead } from "@/lib/majorSets";
import { winChance } from "@/lib/glicko2";
import { SETTLED_RD, majorRatings, ratingsNowFor } from "@/lib/majorRatings";
import { playersHidingStats } from "@/lib/playerStats";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("browse.path.title"), robots: { index: false, follow: false } };
}

async function Path(props: PageProps<"/brackets/[source]/[eventId]/path">) {
  const [{ source, eventId }, sp] = await Promise.all([props.params, props.searchParams]);
  if (!isSource(source)) notFound();
  const group = typeof sp.group === "string" ? sp.group : null;
  const [bracket, t] = await Promise.all([getBracket(source, decodeURIComponent(eventId), group).catch(() => undefined), getT()]);
  if (bracket === null) notFound();
  if (!bracket) return <LoadFailed text={t("browse.bracket.loadFailed", { source: SOURCE_NAMES[source] })} again={t("browse.tryAgain")} />;
  const e = bracket.event;
  const players = entrantsBySeed(bracket);
  const picked = players.find((p) => p.entrantId === sp.player) ?? null;
  const href = (entrant: string) => {
    const q = new URLSearchParams({ player: entrant });
    if (bracket.groupId) q.set("group", bracket.groupId);
    return `/brackets/${source}/${encodeURIComponent(e.eventId)}/path?${q}`;
  };
  const route = picked ? pathOf(bracket, picked.entrantId, projectBracket(bracket)) : [];
  // The bracket's sets come without player ids: asked for this player and the ones they meet.
  const known = picked && route.length && source === "startgg" ? await getStartggPlayerIds([picked.entrantId, ...route.flatMap((s) => (s.opponent ? [s.opponent.entrantId] : []))]) : null;
  const withId = (p: SetPlayer): SetPlayer => ({ ...p, playerId: known?.get(p.entrantId) ?? p.playerId });
  const me = picked && withId(picked);
  const steps = route.map((s) => ({ ...s, opponent: s.opponent && withId(s.opponent) }));
  // Someone projected in from an earlier phase isn't in this bracket yet, so they have no path here to open.
  const here = new Set(players.map((p) => p.entrantId));
  // Head-to-head at majors with each opponent (both with start.gg ids, neither hiding their stats).
  const ids = me?.playerId ? [me.playerId, ...steps.flatMap((s) => (s.opponent?.playerId ? [s.opponent.playerId] : []))] : [];
  const hidden = ids.length ? await playersHidingStats([...new Set(ids)]).catch(() => null) : new Set<string>();
  const records = new Map<string, { w: number; l: number }>();
  if (me?.playerId && hidden && !hidden.has(me.playerId)) {
    const opponents = [...new Set(steps.flatMap((s) => (s.opponent?.playerId && !hidden.has(s.opponent.playerId) ? [s.opponent.playerId] : [])))].slice(0, 10);
    await Promise.all(
      opponents.map(async (o) => {
        const m = await getMajorHeadToHead(me.playerId!, o).catch(() => null);
        if (m?.length) records.set(o, { w: m.filter((x) => x.aWon).length, l: m.filter((x) => !x.aWon).length });
      }),
    );
  }

  // Round 1086: each opponent still to play, the chance their ratings from majors give (both rated and sure enough).
  const odds = new Map<string, number>();
  const rated = ["melee", "ultimate", "pplus", "smash64"] as const;
  if (me?.playerId && hidden && !hidden.has(me.playerId) && e.game && (rated as readonly string[]).includes(e.game)) {
    const ahead = steps.filter((s) => s.state !== "done" && s.opponent?.playerId && !hidden.has(s.opponent.playerId)).map((s) => s.opponent!.playerId!);
    const all = ahead.length ? await majorRatings(e.game).catch(() => null) : null;
    const now = all ? ratingsNowFor(all.players, new Set([me.playerId, ...ahead]), SETTLED_RD) : null;
    const mine = now?.get(me.playerId);
    if (now && mine) for (const o of ahead) {
      const theirs = now.get(o);
      if (theirs) odds.set(o, winChance({ ...mine, vol: 0.06 }, { ...theirs, vol: 0.06 }));
    }
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="text-meta text-muted">
          <Link href={bracketPath(source, e.eventId, bracket.groupId)} className="hover:underline">{e.tournamentName} · {e.eventName}</Link>
        </p>
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 text-2xl font-bold break-words">{me ? t("browse.path.of", { name: me.name }) : t("browse.path.title")}</h1>
          <Hint>{t("browse.path.intro")}</Hint>
        </div>
      </header>
      {me ? (
        steps.length ? (
          <ol className="card divide-y divide-line">
            {steps.map((s) => {
              const rec = s.opponent?.playerId ? records.get(s.opponent.playerId) : undefined;
              return (
                <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className={`w-16 shrink-0 text-meta font-bold uppercase ${s.winnersSide ? "text-brand" : "text-muted"}`}>{localRound(s.round, t)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {s.opponent ? (
                        here.has(s.opponent.entrantId) ? <Link href={href(s.opponent.entrantId)} className="hover:underline">{s.opponent.name}</Link> : s.opponent.name
                      ) : (
                        <span className="text-muted">{t("browse.path.unknown")}</span>
                      )}
                      {s.opponent?.seed ? <span className="ml-2 text-meta font-normal text-muted">{t("event.comm.seed", { n: s.opponent.seed })}</span> : null}
                    </span>
                    <span className="block text-meta text-muted">
                      {s.state === "done" ? (s.won ? t("browse.path.won") : t("browse.path.lost")) : s.state === "live" ? <><Icon name="dot" /> {t("browse.live")}</> : s.projected ? t("browse.path.ifSeeds") : t("browse.path.next")}
                      {rec ? ` · ${t("browse.path.atMajors", { w: rec.w, l: rec.l })}` : ""}
                      {s.state !== "done" && s.opponent?.playerId && odds.has(s.opponent.playerId) ? ` · ${t("browse.path.odds", { pct: Math.min(99, Math.max(1, Math.round(odds.get(s.opponent.playerId)! * 100))) })}` : ""}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="card p-4 text-sm text-muted">{t("browse.path.none")}</p>
        )
      ) : null}
      {/* Nobody to pick from yet: say so (it was a heading over nothing). */}
      {players.length === 0 ? <p className="card p-4 text-sm text-muted">{t("browse.bracket.notSeeded")}</p> : <section className="flex flex-col gap-2">
        <h2 className="font-bold">{me ? t("browse.path.another") : t("browse.path.pick")}</h2>
        <ul className="flex flex-wrap gap-2">
          {players.slice(0, 64).map((p) => (
            <li key={p.entrantId}>
              <Link href={href(p.entrantId)} aria-current={p.entrantId === me?.entrantId ? "page" : undefined} className="chip py-1 text-sm">
                {p.seed ? <span className="mr-1 tabular-nums text-muted">{p.seed}</span> : null}
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>}
    </>
  );
}

export default function BracketPathPage(props: PageProps<"/brackets/[source]/[eventId]/path">) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <Suspense fallback={<PageSkeleton />}>
        <Path {...props} />
      </Suspense>
    </section>
  );
}
