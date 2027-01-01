"use client";
// Whose ranking, and when (round 1693): one character's players, and on ratings, any month since they start. Lists to
// pick from, not links: a link for every mix of game, character and month is thousands of pages for crawlers to walk.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/client";
import { rankHref, type RankQuery } from "@/lib/rankingQuery";

export default function RankFilters({ query, characters, months }: { query: RankQuery; characters: { key: string; name: string }[]; months: { year: string; months: { key: string; name: string }[] }[] }) {
  const t = useT();
  const router = useRouter();
  const [loading, start] = useTransition();
  // What was just picked shows while its list loads.
  const [picked, setPicked] = useState(query);
  const now = loading ? picked : query;
  const go = (change: Partial<RankQuery>) => {
    // From what shows, not the page's query: a second pick while the first loads keeps the first (round 1694).
    const next = { ...now, ...change };
    setPicked(next);
    start(() => router.push(rankHref(next), { scroll: false }));
  };
  if (!characters.length && !months.length) return null;
  return (
    <div className="flex flex-wrap gap-3" aria-busy={loading}>
      {characters.length > 0 && (
        <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1 text-meta font-semibold text-muted">
          {t("history.rank.character")}
          <select value={now.char ?? ""} onChange={(e) => go({ char: e.target.value || null })} className="field w-full text-foreground">
            <option value="">{t("history.rank.allCharacters")}</option>
            {characters.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
        </label>
      )}
      {months.length > 0 && (
        <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1 text-meta font-semibold text-muted">
          {t("history.rank.asOf")}
          <select value={now.asOf ?? ""} onChange={(e) => go({ asOf: e.target.value || null })} className="field w-full text-foreground">
            <option value="">{t("history.rank.today")}</option>
            {months.map((y) => (
              <optgroup key={y.year} label={y.year}>
                {y.months.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
