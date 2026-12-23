// Smashy's own online brackets (round 1615, Matthew: "smashy official online tournaments held on smashy"): one
// address to share that always has the next one, how it works, and who has won. Free, no cash prizes.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import GameBadge from "@/components/GameBadge";
import NintendoNotice from "@/components/host/NintendoNotice";
import FollowButton from "@/components/social/FollowButton";
import Icon from "@/components/ui/Icon";
import LocalTime from "@/components/ui/LocalTime";
import PageHeader from "@/components/ui/PageHeader";
import { MedalCounts } from "@/components/ui/PlaceMark";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { getFollowState } from "@/lib/follows";
import { getSeriesMedals, getUpcomingHostedEvents } from "@/lib/hostedEvents";
import { LangProvider } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import { getLang, getT } from "@/lib/i18n/server";
import { officialAccountId } from "@/lib/official";
import { getPastOfficial } from "@/lib/onlineSeries";
import { pageMeta } from "@/lib/siteMeta";
import { getUserId } from "@/lib/supabase/server";

export const metadata: Metadata = pageMeta("Free online brackets", "Free online brackets for every level, run on Smashy. No entry fee: sign up, check in, play your sets, and get your name on the champions list.");

const STEPS: { title: MessageKey; text: MessageKey }[] = [
  { title: "event.ours.step1", text: "event.ours.step1Text" },
  { title: "event.ours.step2", text: "event.ours.step2Text" },
  { title: "event.ours.step3", text: "event.ours.step3Text" },
];

async function Content() {
  await connection(); // which bracket is next depends on the current time
  const [userId, t, lang] = await Promise.all([getUserId(), getT(), getLang()]);
  const [upcoming, past, smashy] = await Promise.all([
    getUpcomingHostedEvents({ limit: 60, viewerId: userId }).then((all) => all.filter((e) => e.official)).catch(() => []),
    getPastOfficial().catch(() => []),
    officialAccountId().catch(() => null),
  ]);
  const [medals, following] = await Promise.all([
    past.length > 1 ? getSeriesMedals(past.map((e) => e.id)).catch(() => []) : Promise.resolve([]),
    upcoming.length === 0 && smashy && smashy !== userId ? getFollowState(userId, smashy).catch(() => null) : Promise.resolve(null),
  ]);
  return (
    <LangProvider lang={lang}>
      <div className="flex flex-col gap-6 p-4">
        <PageHeader title={t("event.ours.title")} />
        <p className="text-lg leading-snug font-semibold">{t("event.ours.lead")}</p>

        {upcoming.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {upcoming.map((e) => (
              <li key={e.id}>
                <Link href={`/host/${e.id}`} className="card flex flex-wrap items-center gap-3 p-4 hover:bg-surface">
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="flex flex-wrap items-center gap-2 text-lg font-bold">{e.name} <GameBadge game={e.game} /></span>
                    <span className="block text-sm text-muted"><LocalTime iso={e.startsAt} style="dayDateTime" zone />{e.entrantCount > 0 && ` · ${t("event.screen.signedUp", { n: e.entrantCount })}`}</span>
                  </span>
                  <span className="btn btn-md btn-primary">{t(e.status === "open" ? "event.series.signUp" : "event.series.watch")}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <section className="card flex flex-wrap items-center gap-3 p-4">
            <p className="min-w-0 flex-1 basis-56"><b className="block">{t("event.ours.none")}</b><span className="text-sm text-muted">{t("event.ours.noneText")}</span></p>
            {smashy && following !== null && <FollowButton profileId={smashy} state={following} isProtected={false} signedIn={!!userId} />}
            <Link href="/events?tab=online" className="btn btn-md btn-outline">{t("event.ours.others")}</Link>
          </section>
        )}

        <section className="flex flex-col gap-2" aria-labelledby="how">
          <h2 id="how" className="font-bold">{t("event.ours.how")}</h2>
          <ol className="card divide-y divide-line">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-3 px-4 py-3">
                <span className="w-5 shrink-0 text-xl font-black italic text-brand" aria-hidden="true">{i + 1}</span>
                <span><b className="block">{t(s.title)}</b><span className="text-sm text-muted">{t(s.text)}</span></span>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-2" aria-labelledby="champions">
          <h2 id="champions" className="font-bold"><Icon name="trophy" className="text-[var(--gold)]" /> {t("event.ours.champions")}</h2>
          <p className="text-sm text-muted">{t("event.ours.playFor")}</p>
          {past.length > 0 && (
            <ol className="card divide-y divide-line">
              {past.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-base font-bold">
                    {e.champion ? (e.champion.handle ? <Link href={`/u/${e.champion.handle}`} className="hover:underline">{e.champion.tag}</Link> : e.champion.tag) : t("event.player")}
                  </span>
                  <GameBadge game={e.game} />
                  <Link href={`/host/${e.id}`} className="min-w-0 truncate text-muted hover:underline">{e.name} · <LocalTime iso={e.startsAt} style="date" /></Link>
                </li>
              ))}
            </ol>
          )}
          {medals.length > 0 && (
            <ol className="card divide-y divide-line" aria-label={t("event.series.best")}>
              {medals.map((m) => (
                <li key={m.handle} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <Link href={`/u/${m.handle}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">{m.tag}</Link>
                  <MedalCounts gold={m.gold} silver={m.silver} bronze={m.bronze} />
                </li>
              ))}
            </ol>
          )}
        </section>

        <NintendoNotice />
      </div>
    </LangProvider>
  );
}

export default function OnlinePage() {
  return (
    <Suspense fallback={<CardListSkeleton />}>
      <Content />
    </Suspense>
  );
}
