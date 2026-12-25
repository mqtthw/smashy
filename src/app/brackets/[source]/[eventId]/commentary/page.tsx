// The commentator page for start.gg and parry.gg brackets (round 1071, docs/luckystats-parity-plan.md #19; Lucky
// Stats' Live Commentator): for casters, the set being played (or any set picked) with what's worth saying about both
// players: their seed, their run through this bracket, their head-to-head at majors (Smashy's saved history, no
// start.gg requests) and, for signed-in members, in their recent sets on start.gg. Refreshes itself while the bracket
// is live. Players who asked not to be shown get no head-to-head. Hosted brackets have /host/[id]/commentary.
import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import LoadFailed from "@/components/brackets/LoadFailed";
import AutoRefresh from "@/components/brackets/AutoRefresh";
import MajorHeadToHead from "@/components/history/MajorHeadToHead";
import LuckyHeadToHead from "@/components/stats/LuckyHeadToHead";
import { luckyStatsOn } from "@/lib/luckyStats";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { getBracket, getEventPodium, isSource } from "@/lib/brackets";
import { otherSets, pickCommentarySet, runOf, runRecord } from "@/lib/brackets/commentary";
import { movesOn, refreshWindow } from "@/lib/brackets/refreshWindow";
import { scoreLine } from "@/lib/brackets/score";
import { getStartggPlayerIds } from "@/lib/brackets/startgg";
import { SOURCE_NAMES, bracketPath } from "@/lib/brackets/types";
import type { SetPlayer } from "@/lib/brackets/types";
import { localRound } from "@/lib/i18n/rounds";
import { getT } from "@/lib/i18n/server";
import { combinedHeadToHead } from "@/lib/playerCompare";
import { getVisibleRecentSets, playerOnSmashy } from "@/lib/playerStats";
import { getUserId } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("event.comm.title"), robots: { index: false, follow: false } };
}

async function Commentary(props: PageProps<"/brackets/[source]/[eventId]/commentary">) {
  const [{ source, eventId }, sp] = await Promise.all([props.params, props.searchParams]);
  if (!isSource(source)) notFound();
  const group = typeof sp.group === "string" ? sp.group : null;
  const picked = typeof sp.set === "string" ? sp.set : null;
  const [bracket, t, userId] = await Promise.all([getBracket(source, decodeURIComponent(eventId), group).catch(() => undefined), getT(), getUserId()]);
  if (bracket === null) notFound();
  if (!bracket) return <LoadFailed text={t("browse.bracket.loadFailed", { source: SOURCE_NAMES[source] })} again={t("browse.tryAgain")} auto={4} />;
  const e = bracket.event;
  const set = pickCommentarySet(bracket, picked);
  const others = otherSets(bracket, set);
  // With this pool, for a picked set. "Follow live" keeps the visitor's own link: without a pool it moves on with the event.
  const here = (q: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (bracket.groupId) p.set("group", bracket.groupId);
    for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
    return `/brackets/${source}/${encodeURIComponent(e.eventId)}/commentary?${p}`;
  };

  // Both players' head-to-head: only for players who allow being shown, and recent sets only for members (each
  // asks start.gg).
  // The bracket's sets come without player ids: asked for these two.
  const pair = set ? (set.players as [SetPlayer, SetPlayer]) : null;
  const known = pair && source === "startgg" ? await getStartggPlayerIds(pair.map((p) => p.entrantId)) : null;
  const [a, b] = pair ? pair.map((p): SetPlayer => ({ ...p, playerId: known?.get(p.entrantId) ?? p.playerId })) : [null, null];
  const ids = a?.playerId && b?.playerId ? [a.playerId, b.playerId] : null;
  const allowed = ids ? await Promise.all(ids.map((id) => playerOnSmashy(id).then((r) => r.allowed).catch(() => false))) : [false, false];
  const showH2h = !!ids && allowed[0] && allowed[1];
  const recent = showH2h && userId && ids ? await Promise.all(ids.map((id) => getVisibleRecentSets(id).catch(() => null))) : null;
  const h2h = recent?.[0] && recent[1] && ids ? combinedHeadToHead(recent[0], recent[1], ids[0], ids[1]) : null;

  const player = (p: SetPlayer) => {
    const run = runOf(bracket, p.entrantId);
    const rec = runRecord(run);
    return (
      <section className="card flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div>
          <p className="text-2xl font-black leading-tight">
            {p.prefix ? <span className="text-muted">{p.prefix} | </span> : null}
            {p.playerId ? <Link href={`/players/${p.playerId}`} className="hover:underline">{p.name}</Link> : p.name}
          </p>
          <p className="text-sm text-muted">{p.seed ? t("event.comm.seed", { n: p.seed }) : t("event.comm.unseeded")}</p>
        </div>
        <div>
          <p className="text-meta font-bold uppercase text-muted">{t("event.comm.thisBracket")}</p>
          {run.length ? (
            <>
              <p className="text-sm font-semibold">{t("event.comm.inSets", { w: rec.wins, l: rec.losses })}</p>
              <ol className="mt-1 flex flex-col gap-0.5 text-sm">
                {run.map((r) => (
                  <li key={r.id} className="flex gap-2">
                    <span className={`w-5 shrink-0 font-bold ${r.won ? "text-success" : "text-danger"}`}>{r.won ? t("event.comm.won") : t("event.comm.lost")}</span>
                    <span className="min-w-0 flex-1 truncate">{r.opponent}</span>
                    <span className="shrink-0 tabular-nums text-muted">{r.dq ? "DQ" : scoreLine(r.score[0], r.score[1])}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="text-sm text-muted">{t("event.comm.firstSet")}</p>
          )}
        </div>
      </section>
    );
  };

  // Before the first set too, so "not started" gives way to it; and between phases, when the link moves on to the next.
  const onward = movesOn(bracket, group) && !(await getEventPodium(source, bracket));
  return (
    <>
      {(!bracket.finished || onward) && <AutoRefresh seconds={onward ? 60 : 30} {...refreshWindow(bracket)} />}
      <header className="flex flex-col gap-1">
        <h1 className="text-meta font-normal text-muted">
          <Link href={bracketPath(source, e.eventId, bracket.groupId)} className="hover:underline">{e.tournamentName} · {e.eventName}</Link> · {t("event.comm.title")}
        </h1>
        <p className="text-meta text-muted">
          {picked && set?.id === picked ? (
            <>
              {t("event.comm.picked")} <Link href={`/brackets/${source}/${encodeURIComponent(e.eventId)}/commentary${group ? `?group=${encodeURIComponent(group)}` : ""}`} className="link">{t("event.comm.followLive")}</Link>
            </>
          ) : (
            t("event.comm.followsLive")
          )}
        </p>
        {/* Round 1077: the score overlay for streams (an OBS browser source), following the same set. */}
        <p className="text-meta text-muted">
          {t("event.comm.overlay")}{" "}
          <a href={`/brackets/${source}/${encodeURIComponent(e.eventId)}/overlay${bracket.groupId ? `?group=${encodeURIComponent(bracket.groupId)}` : ""}`} className="link break-all">
            {`smashy.gg/brackets/${source}/${e.eventId}/overlay`}
          </a>
        </p>
      </header>
      {!set || !a || !b ? (
        <p className="card p-4 text-sm text-muted">{bracket.finished ? t("event.comm.noSet") : t("event.comm.notStarted")}</p>
      ) : (
        <>
          <p className="text-center text-sm font-bold uppercase tracking-wide">
            {localRound(set.roundLabel, t)}
            {set.state === "live" && <span className="ml-2 text-brand"><Icon name="dot" /> {t("browse.live")}</span>}
            {set.state !== "pending" && (a.score !== null || b.score !== null) ? <span className="ml-2 tabular-nums">{scoreLine(a.score, b.score)}</span> : null}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            {player(a)}
            {player(b)}
          </div>
          {showH2h && ids ? (
            <>
              {h2h && (
                <section className="card flex flex-col gap-1 p-4">
                  <p className="text-meta font-bold uppercase text-muted">{t("event.comm.h2hRecent")}</p>
                  {h2h.meetings.length ? (
                    <>
                      <p className="text-lg font-black tabular-nums">{a.name} {h2h.aWins}–{h2h.bWins} {b.name}</p>
                      <ul className="text-sm text-muted">
                        {h2h.meetings.slice(0, 4).map((m) => (
                          <li key={m.id} className="truncate">
                            {m.aWon ? a.name : b.name} · {m.dq ? "DQ" : scoreLine(m.aScore, m.bScore)} · {m.tournamentName}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-sm text-muted">{t("event.comm.h2hNone")}</p>
                  )}
                </section>
              )}
              <Suspense fallback={null}>
                <MajorHeadToHead a={ids[0]} b={ids[1]} aTag={a.name} bTag={b.name} t={t} />
              </Suspense>
              {/* Locals too, from Lucky Stats (round 1118), for Melee. `key`: a new set starts a new lookup. */}
              {e.game === "melee" && luckyStatsOn() && (
                <LuckyHeadToHead key={`${ids[0]}-${ids[1]}`} a={{ id: ids[0], name: a.name }} b={{ id: ids[1], name: b.name }} />
              )}
              {!userId && <p className="text-meta text-muted">{t("event.comm.signInForRecent")}</p>}
            </>
          ) : null}
        </>
      )}
      {others.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">{t("event.comm.others")}</h2>
          <ul className="card divide-y divide-line">
            {others.slice(0, 12).map((s) => (
              <li key={s.id}>
                <Link href={here({ set: s.id })} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-surface">
                  <span className="min-w-0 flex-1 truncate font-semibold">{s.players[0]?.name} vs {s.players[1]?.name}</span>
                  <span className="shrink-0 text-meta text-muted">{localRound(s.roundLabel, t)}{s.state === "live" ? ` · ${t("browse.live")}` : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function BracketCommentaryPage(props: PageProps<"/brackets/[source]/[eventId]/commentary">) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <Suspense fallback={<PageSkeleton />}>
        <Commentary {...props} />
      </Suspense>
    </section>
  );
}
