"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { bracketPath, type BracketGroup, type BracketSource } from "@/lib/brackets/types";
import { useT } from "@/lib/i18n/client";

/** Up to this many brackets in an event show as a row of buttons; more (pools) stay a list to pick from. */
const AS_BUTTONS = 6;

/**
 * Switch between the brackets of one event (pools, or phases like "Bracket", "Selection", "Top 8").
 * A few are shown side by side in the event's order, so its shape is visible at a glance (round 1578:
 * they were a list labeled "Pool", which hid that The Contract runs three brackets). No preloading:
 * each bracket is only fetched when someone opens it.
 */
export default function GroupPicker({ source, eventId, groups, current, mine = [] }: { source: BracketSource; eventId: string; groups: BracketGroup[]; current: string; mine?: string[] }) {
  const router = useRouter();
  const t = useT();
  // The pool just picked shows in the list while its page loads (it used to jump back to the old one, round 1625).
  const [picked, setPicked] = useState(current);
  const [loading, start] = useTransition();
  // The bracket you're on is in view in the row of buttons, however far along it is.
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (on && row.current) row.current.scrollLeft = on.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [current]);
  if (groups.length < 2) return null;
  if (groups.length <= AS_BUTTONS) {
    return (
      <nav ref={row} aria-label={t("hostbracket.page.parts")} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {groups.map((g, i) => (
          <Link key={g.id} href={bracketPath(source, eventId, g.id)} prefetch={false} aria-current={g.id === current ? "page" : undefined} className="chip shrink-0 py-1 text-meta">
            <span aria-hidden className="mr-1.5 font-mono opacity-60">{i + 1}</span>
            {g.label}{mine.includes(g.id) ? t("browse.bracket.you") : ""}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <label className="flex items-center gap-2 text-meta">
      <span className="shrink-0 font-semibold">{t("hostbracket.round.poolOnly")}</span>
      <select
        id="bracket-group"
        value={loading ? picked : current}
        aria-busy={loading}
        onChange={(e) => {
          const to = e.target.value;
          setPicked(to);
          start(() => router.push(bracketPath(source, eventId, to)));
        }}
        className="field min-w-0 flex-1 py-1.5"
      >
        {groups.map((g) => <option key={g.id} value={g.id}>{g.label}{mine.includes(g.id) ? t("browse.bracket.you") : ""}</option>)}
      </select>
    </label>
  );
}
