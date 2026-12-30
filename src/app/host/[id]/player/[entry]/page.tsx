// One player's run in a bracket on Smashy (round 1686): their place, their sets, and a link to share.
// For a walk-in it asks "is this you?": they sign up, the host confirms, and the run counts on their
// profile. Shows only what the bracket already shows this viewer; not for search engines.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, cache } from "react";
import GameBadge from "@/components/GameBadge";
import WalkInClaim from "@/components/host/WalkInClaim";
import Hint from "@/components/ui/Hint";
import Icon from "@/components/ui/Icon";
import LocalTime from "@/components/ui/LocalTime";
import NewTab from "@/components/ui/NewTab";
import ShareButton from "@/components/ui/ShareButton";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { currentSetFor } from "@/lib/bracketEngine";
import { scoreLine } from "@/lib/brackets/score";
import { pathRecord, playerPath } from "@/lib/commentary";
import { findEntry, findRunPath, runPath, shared } from "@/lib/entrantRuns";
import { GAMES } from "@/lib/games";
import { bracketParts, bracketPlayers, loadEngineSets, toBracket } from "@/lib/hostedBracket";
import { getHostedEntrants, getHostedEvent, getSeriesEditions, runsEvent } from "@/lib/hostedEvents";
import { getClaimState } from "@/lib/hostedExtras";
import { entryIdFor } from "@/lib/hostedTeams";
import { LangProvider } from "@/lib/i18n/client";
import { ordinalFor } from "@/lib/i18n/ordinal";
import { localRound } from "@/lib/i18n/rounds";
import { getLang, getT } from "@/lib/i18n/server";
import { signInPath } from "@/lib/returnTo";
import { ownPictureMeta } from "@/lib/siteMeta";
import { getUserId } from "@/lib/supabase/server";
import { unixNow } from "@/lib/format";

// Read once for the page's title and the page itself.
const eventOnce = cache((id: string) => getHostedEvent(id));
const entrantsOnce = cache((id: string, teams: boolean) => getHostedEntrants(id, { teams }));

export async function generateMetadata({ params }: PageProps<"/host/[id]/player/[entry]">): Promise<Metadata> {
  const { id, entry } = await params;
  const [e, t, lang] = await Promise.all([eventOnce(id).catch(() => null), getT(), getLang()]);
  if (!e || e.removed) return { title: "Event not found", robots: { index: false } };
  const who = findEntry(await entrantsOnce(e.id, e.teamSize === 2).catch(() => []), entry);
  if (!who) return { title: e.name, robots: { index: false } };
  const placed = e.status === "completed" && who.placement;
  const title = placed ? t("event.run.titlePlaced", { name: who.tag, place: ordinalFor(lang, who.placement!), n: e.entrantCount, event: e.name }) : t("event.run.title", { name: who.tag, event: e.name });
  const picture = placed ? `/host/${e.id}/result/${(who.members?.find((m) => m.handle)?.handle ?? who.handle) || who.userId}.png${lang === "en" ? "" : `?lang=${lang}`}` : `/host/${e.id}/opengraph-image`;
  const text = t("event.run.metaText", { name: who.tag, game: GAMES[e.game].name });
  return ownPictureMeta(title, text, {
    robots: { index: false },
    openGraph: { title, description: text, siteName: "Smashy", type: "website", images: [{ url: picture, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, images: [picture] },
  });
}

async function Run({ params }: { params: PageProps<"/host/[id]/player/[entry]">["params"] }) {
  const { id, entry } = await params;
  const [event, userId, t, lang] = await Promise.all([eventOnce(id), getUserId(), getT(), getLang()]);
  if (!event || event.removed) notFound();
  if (event.format === "social" || !["in_progress", "completed"].includes(event.status)) redirect(`/host/${event.id}`);
  const doubles = event.teamSize === 2;
  const [entrants, sets, players, myId, isHost, editions] = await Promise.all([
    entrantsOnce(event.id, doubles),
    loadEngineSets(event.id),
    bracketPlayers(event.id),
    entryIdFor(event, userId).catch(() => null),
    runsEvent(event, userId),
    getSeriesEditions(event).catch(() => []),
  ]);
  const who = findEntry(entrants, entry);
  // Gone (a walk-in who has since claimed the entry, a changed handle) or hidden from this viewer: the list has the names as they are now.
  if (!who) redirect(`${findRunPath(event.id)}?all=1`);

  const mine = who.userId === myId;
  const finished = event.status === "completed";
  const path = playerPath(sets, who.userId);
  const { wins, losses } = pathRecord(path);
  const next = finished ? undefined : currentSetFor(sets, who.userId);
  // What each set is called on the bracket ("Winners Semi-Final"), by set id.
  const roundOf = new Map<string, string>();
  const parts = bracketParts(event, sets);
  for (const part of parts.length ? parts : [{ label: "", pool: null }])
    for (const r of toBracket(event, sets, players, part.pool).rounds)
      for (const x of r.sets) roundOf.set(x.id, parts.length > 1 && part.pool !== null ? `${localRound(part.label, t)} · ${localRound(x.roundLabel, t)}` : localRound(x.roundLabel, t));
  const nameOf = (pid: string | null) => (pid ? players.get(pid)?.tag : null) ?? t("event.player");
  const here = runPath(event.id, { id: who.userId, handle: who.handle });
  const place = finished ? who.placement : null;
  const nextEdition = editions.find((ed) => ed.id !== event.id && ed.status === "open" && ed.startsAt > event.startsAt && Date.parse(ed.startsAt) > unixNow() * 1000);

  // A singles walk-in's entry can become its player's (round 1655); not for someone already in it, or running it.
  const inIt = !!myId && entrants.some((e) => e.userId === myId); // (in singles, myId is the viewer's own account, in the event or not)
  const claimable = !!who.guest && !doubles && !inIt && !isHost;
  const claim = claimable && userId ? await getClaimState(event.id, userId).catch(() => null) : null;
  const cardHandle = who.members ? who.members.find((m) => m.handle)?.handle : who.handle;

  return (
    <LangProvider lang={lang}>
      <Link href={`/host/${event.id}`} className="text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> {event.name}</Link>
      <header className="flex flex-col gap-1">
        <h1 className="title-plain flex flex-wrap items-center gap-2 text-3xl font-bold">
          {who.handle ? <Link href={`/u/${who.handle}`} className="hover:underline">{who.tag}</Link> : who.tag}
          {mine && <span className="badge border border-line">{doubles ? t("event.yourTeam") : t("event.you")}</span>}
        </h1>
        <p className="flex flex-wrap items-baseline gap-x-3">
          {place && (
            <span className="text-2xl font-black">
              <span className={place === 1 ? "text-brand" : ""}>{ordinalFor(lang, place)}</span> <span className="text-base font-semibold text-muted">{t("event.pic.of", { n: Math.max(event.entrantCount, place) })}</span>
            </span>
          )}
          {path.length > 0 && <span className="text-muted">{t("event.comm.inSets", { w: wins, l: losses })}</span>}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <GameBadge game={event.game} /> <LocalTime iso={event.startsAt} style="dayDateTime" />
        </p>
      </header>

      {claimable && !userId && (
        <div className="card flex flex-col gap-3 p-4">
          <p>
            <b>{t("event.run.isYou", { name: who.tag })}</b> {t("event.run.isYouText")} <Hint>{t("entering.claim.hint")}</Hint>
          </p>
          <Link prefetch={false} href={signInPath(here)} className="btn btn-md btn-primary self-start">{t("event.run.thatsMe")}</Link>
        </div>
      )}
      {claimable && userId && (
        <div className="card p-4">
          <WalkInClaim eventId={event.id} signedIn walkIns={[{ id: who.userId, tag: who.tag }]} asked={claim?.asked === who.userId ? claim.asked : null} match={who.userId} />
        </div>
      )}

      {next && (
        <p className="card p-4 text-sm">
          <b>{t("event.run.nowPlaying")}</b>{" "}
          <Link href={`/host/set/${next.key}`} className="link">{t("hostbracket.path.vs", { name: nameOf(next.p[0].id === who.userId ? next.p[1].id : next.p[0].id) })}</Link>
        </p>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="sets">
        <h2 id="sets" className="font-bold">{t("event.run.sets")}</h2>
        {path.length ? (
          <ol className="card divide-y divide-line">
            {path.map((p) => (
              <li key={p.key}>
                <Link href={`/host/set/${p.key}`} prefetch={false} rel="nofollow" className="flex items-center gap-3 px-4 py-2 hover:bg-surface">
                  <span className={`w-5 shrink-0 font-bold ${p.won ? "text-success" : "text-danger"}`}>{p.won ? t("event.comm.won") : t("event.comm.lost")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t("hostbracket.path.vs", { name: nameOf(p.opponent) })}</span>
                    <span className="block truncate text-meta text-muted">{roundOf.get(p.key) ?? ""}</span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums">{scoreLine(p.score[0], p.score[1])}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted">{finished ? t("event.run.noSets") : t("event.run.noSetsYet")}</p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <ShareButton path={shared(here)} title={t("event.run.title", { name: who.tag, event: event.name })} label={t("event.run.share")} showLabel className="btn btn-md btn-outline" />
        {place && (
          <a href={`/host/${event.id}/result/${cardHandle || who.userId}.png${lang === "en" ? "" : `?lang=${lang}`}`} target="_blank" rel="noopener nofollow" className="btn btn-md btn-ghost">
            <Icon name="image" /> {t("event.run.picture")}<NewTab />
          </a>
        )}
      </div>

      {nextEdition && (
        <Link href={`/host/${nextEdition.id}`} className="card flex items-center gap-3 p-4 hover:bg-surface">
          <Icon name="repeat" className="text-2xl text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{t("event.nextEdition", { name: nextEdition.name })}</span>
            <span className="block text-meta text-muted"><LocalTime iso={nextEdition.startsAt} style="dayDateTime" /></span>
          </span>
          <b className="shrink-0 text-brand">{t("event.signUpArrow")}</b>
        </Link>
      )}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href={`/host/${event.id}/bracket`} className="link">{t("event.run.bracket")}</Link>
        <Link href={`${findRunPath(event.id)}?all=1`} prefetch={false} className="link">{t("event.run.everyone")}</Link>
      </p>
    </LangProvider>
  );
}

export default function RunPage(props: PageProps<"/host/[id]/player/[entry]">) {
  return (
    <section className="flex flex-col gap-4 p-4">
      <Suspense fallback={<PageSkeleton />}>
        <Run params={props.params} />
      </Suspense>
    </section>
  );
}
