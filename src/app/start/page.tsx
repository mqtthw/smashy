// "Made for you" (round 1696): the page a new member gets after joining, at its own address, so the people who were sent
// back to what they were doing can still find it (a row on the Feed). components/start/MadeForYou.tsx.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import MadeForYou, { StartDoors } from "@/components/start/MadeForYou";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { parseMains } from "@/lib/characters";
import { isGameKey } from "@/lib/games";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { isRegion } from "@/lib/regions";
import { createClient, getUserId } from "@/lib/supabase/server";
import { getViewerRegion } from "@/lib/viewerRegion";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("feed.start.title"), robots: { index: false } };
}

async function Start({ searchParams }: Pick<PageProps<"/start">, "searchParams">) {
  const userId = await getUserId();
  if (!userId) redirect("/signin?next=%2Fstart");
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("home_city, region, games, mains").eq("id", userId).maybeSingle();
  if (error) throw new Error(`profile: ${error.message}`);
  if (!data) redirect("/welcome");
  const [t, lang, { near }] = await Promise.all([getT(), getLang(), searchParams]);
  const region = isRegion(data.region) ? data.region : await getViewerRegion(userId);
  return (
    <LangProvider lang={lang}>
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-bold">{t("feed.start.title")}</h1>
        <MadeForYou me={{ userId, city: data.home_city, games: (data.games ?? []).filter(isGameKey), mains: parseMains(data.mains), region, near: typeof near === "string" ? near : null }} lang={lang} t={t} />
        <StartDoors t={t} />
      </div>
    </LangProvider>
  );
}

export default function StartPage({ searchParams }: PageProps<"/start">) {
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
      <Suspense fallback={<PageSkeleton />}>
        <Start searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
