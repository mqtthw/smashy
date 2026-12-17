import type { Metadata } from "next";
import { Suspense } from "react";
import OpenLinkForm from "./OpenLinkForm";
import { RecentBracketsList } from "@/components/brackets/RecentBrackets";
import PastFinder from "@/components/brackets/PastFinder";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import LiveOnSmashy from "./LiveOnSmashy";
import { T } from "@/lib/i18n/client";
import PageHeader from "@/components/ui/PageHeader";

export const metadata: Metadata = {
  title: "Smash Bros. brackets: open any bracket, find past tournaments",
  description: "Fast brackets for any start.gg or parry.gg event, brackets running live on Smashy, and a finder for finished tournaments by region, game, year and size.",
};

/**
 * Every way to a bracket on one page (round 854, Matthew: "Open any bracket" and "Past tournaments" felt
 * redundant as separate pages): paste a link, the ones you opened lately, brackets running on Smashy
 * now, and the past-tournament finder (it was /events/past, which now redirects here). The majors and
 * online-today lists that used to sit here are on Events and in the side column already.
 */
export default function BracketsPage(props: PageProps<"/brackets">) {
  return (
    <section className="flex flex-col gap-5 p-4">
      {/* Round 1320: the intro and the old footer line are behind the "?". */}
      <PageHeader title={<T k="browse.brackets.title" />} hint={<><T k="browse.brackets.intro" /> <T k="browse.brackets.footer" /></>} />
      <OpenLinkForm />
      <RecentBracketsList />
      <Suspense fallback={null}>
        <LiveOnSmashy />
      </Suspense>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <PastFinder searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
