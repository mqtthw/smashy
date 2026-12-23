// Start a league (step L1): name, game, where, when, how many weeks, playoffs.
import Icon from "@/components/ui/Icon";
import PageHeader from "@/components/ui/PageHeader";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { T } from "@/lib/i18n/client";
import { getUserId } from "@/lib/supabase/server";
import { NewLeagueForm } from "../parts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("league.start") };
}

async function Form() {
  const [userId, t] = await Promise.all([getUserId(), getT()]);
  if (!userId) {
    return (
      <div className="card flex flex-col gap-3 p-4">
        <p>{t("league.new.signIn")}</p>
        <Link prefetch={false} href="/signin?next=/leagues/new" className="btn btn-md btn-primary self-start">{t("signin.pageTitle")}</Link>
      </div>
    );
  }
  return <NewLeagueForm />;
}

export default function NewLeaguePage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <PageHeader
        back={<Link href="/leagues" className="text-sm text-muted hover:underline"><Icon name="arrowLeft" /> <T k="league.title" /></Link>}
        title={<T k="league.start" />}
        hint={<T k="league.new.intro" />}
      />
      <Suspense fallback={null}>
        <Form />
      </Suspense>
    </section>
  );
}
