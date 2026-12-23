// A rating's rough tier (round 1083/1084, lib/majorRatings.ts tierOf): S, A, B in gold, silver and bronze, then plain.
import type { getT } from "@/lib/i18n/server";
import { tierOf } from "@/lib/majorRatings";

const TIER_PCT = { s: 1, a: 5, b: 15, c: 40, d: 100 } as const;
const TIER_CLASS = { s: "bg-[var(--metal-1)] text-black", a: "bg-[var(--metal-2)] text-black", b: "bg-[var(--metal-3)] text-black", c: "bg-[var(--chart-track)] text-foreground", d: "bg-[var(--chart-track)] text-muted" } as const;

export default function RatingTier({ rank, total, t }: { rank: number; total: number; t: Awaited<ReturnType<typeof getT>> }) {
  const tier = tierOf(rank, total);
  return (
    <span title={t("history.rank.tierTitle", { pct: TIER_PCT[tier] })} className={`inline-flex size-6 shrink-0 items-center justify-center rounded-[2px] text-meta font-bold ${TIER_CLASS[tier]}`}>
      {tier.toUpperCase()}
    </span>
  );
}
