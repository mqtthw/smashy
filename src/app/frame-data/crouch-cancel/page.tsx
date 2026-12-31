// The crouch cancel calculator (round 1689): from what percent each of one character's moves knocks another down.
// /frame-data/crouch-cancel?from=fox&to=marth opens on that pair.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import CrouchCalc from "@/components/frames/CrouchCalc";
import Icon from "@/components/ui/Icon";
import PageHeader from "@/components/ui/PageHeader";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { FRAME_STATS, hasFrameData } from "@/lib/frameDataFiles";
import { T } from "@/lib/i18n/client";
import { pageMeta } from "@/lib/siteMeta";

export const metadata: Metadata = pageMeta(
  "Melee crouch cancel and ASDI down calculator",
  "Pick two Super Smash Bros. Melee characters and see from what percent each move knocks down through crouch cancel and ASDI down, fresh or stale.",
);

async function Calc({ searchParams }: { searchParams: PageProps<"/frame-data/crouch-cancel">["searchParams"] }) {
  const { from, to } = await searchParams;
  const pick = (v: string | string[] | undefined, other: string) => (typeof v === "string" && hasFrameData(v) ? v : other);
  return <CrouchCalc weights={Object.fromEntries(Object.entries(FRAME_STATS).map(([k, s]) => [k, s.weight]))} from={pick(from, "fox")} to={pick(to, "marth")} />;
}

export default function CrouchCancelPage({ searchParams }: PageProps<"/frame-data/crouch-cancel">) {
  return (
    <section className="flex flex-col gap-4 p-4">
      <PageHeader
        back={<Link href="/frame-data" className="self-start py-0.5 text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> <T k="frames.title" /></Link>}
        title={<T k="frames.calc" />}
        hint={<T k="frames.calcLine" />}
      />
      <Suspense fallback={<CardListSkeleton count={4} label="Loading…" />}>
        <Calc searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
