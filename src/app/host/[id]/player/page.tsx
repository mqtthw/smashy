// "Find your name" (round 1686): everyone in a bracket, each name leading to that player's own page.
// The one link a host gives the room (Discord, the venue screen's code). Someone who's signed in and
// in the bracket goes straight to their own page; ?all=1 shows the list anyway.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import GameBadge from "@/components/GameBadge";
import FindName from "@/components/host/FindName";
import Icon from "@/components/ui/Icon";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { byPlace, runPath } from "@/lib/entrantRuns";
import { getHostedEntrants, getHostedEvent } from "@/lib/hostedEvents";
import { entryIdFor } from "@/lib/hostedTeams";
import { LangProvider } from "@/lib/i18n/client";
import { ordinalFor } from "@/lib/i18n/ordinal";
import { getLang, getT } from "@/lib/i18n/server";
import { ownPictureMeta } from "@/lib/siteMeta";
import { getUserId } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/host/[id]/player">): Promise<Metadata> {
  const { id } = await params;
  const [e, t] = await Promise.all([getHostedEvent(id).catch(() => null), getT()]);
  if (!e || e.removed) return { title: "Event not found", robots: { index: false } };
  const title = t("event.run.findTitle", { event: e.name });
  const picture = e.status === "completed" ? `/host/${e.id}/top8.png` : `/host/${e.id}/opengraph-image`;
  return ownPictureMeta(title, t("event.run.findText"), {
    robots: { index: false },
    openGraph: { title, description: t("event.run.findText"), siteName: "Smashy", type: "website", images: [{ url: picture, width: 1200, height: 630, alt: e.name }] },
    twitter: { card: "summary_large_image", images: [picture] },
  });
}

async function Names({ params, searchParams }: PageProps<"/host/[id]/player">) {
  const [{ id }, { all }] = await Promise.all([params, searchParams]);
  const [event, userId, t, lang] = await Promise.all([getHostedEvent(id), getUserId(), getT(), getLang()]);
  if (!event || event.removed) notFound();
  if (event.format === "social" || !["in_progress", "completed"].includes(event.status)) redirect(`/host/${event.id}`); // no bracket to have a run in
  const [entrants, myId] = await Promise.all([getHostedEntrants(event.id, { teams: event.teamSize === 2 }), entryIdFor(event, userId).catch(() => null)]);
  const mine = myId && !all ? entrants.find((e) => e.userId === myId) : null;
  if (mine) redirect(runPath(event.id, { id: mine.userId, handle: mine.handle }));
  return (
    <LangProvider lang={lang}>
      <Link href={`/host/${event.id}`} className="text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> {event.name}</Link>
      <header className="flex flex-col gap-1">
        <h1 className="title-plain flex flex-wrap items-center gap-2 text-2xl font-bold">
          {t("event.run.find")} <GameBadge game={event.game} />
        </h1>
        <p className="text-sm text-muted">{t("event.run.findText")}</p>
      </header>
      <FindName
        rows={byPlace(entrants).map((e) => ({
          href: runPath(event.id, { id: e.userId, handle: e.handle }),
          name: e.tag,
          place: event.status === "completed" && e.placement ? ordinalFor(lang, e.placement) : null,
          walkIn: !!e.guest && !e.members,
        }))}
      />
    </LangProvider>
  );
}

export default function FindRunPage(props: PageProps<"/host/[id]/player">) {
  return (
    <section className="flex flex-col gap-4 p-4">
      <Suspense fallback={<CardListSkeleton label="Loading names…" />}>
        <Names params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
