"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { playerPathElsewhere } from "@/app/brackets/actions";
import type { EventPathPart } from "@/lib/brackets/eventPath";
import type { PathStep } from "@/lib/brackets/path";
import { scoreLine } from "@/lib/brackets/score";
import { bracketPath, type Bracket } from "@/lib/brackets/types";
import { useT } from "@/lib/i18n/client";
import { localRound } from "@/lib/i18n/rounds";

type Shown = { key: string; where?: string; round: string; opponent: string | null; state: "won" | "lost" | "open"; score: string | null; toLosers: boolean };

/**
 * The looked-for player's whole path in one row (round 1605): every set in play order across Winners
 * and Losers, the set that sent them to Losers marked. Tapping a set shows it in the tree, on
 * whichever side it's on. Round 1585: "Other brackets" adds their sets from the event's other
 * brackets (pools, Top 64…), fetched only when tapped.
 */
export default function PathRow({ bracket, steps, name, focus, onPick }: { bracket: Bracket; steps: PathStep[]; name: string; focus: string | null; onPick: (step: PathStep) => void }) {
  const t = useT();
  const { source, eventId, groups } = bracket.event;
  const [others, setOthers] = useState<{ name: string; parts: EventPathPart[] | null } | null>(null);
  const [loading, startLoading] = useTransition();
  const mine = others?.name === name ? others : null;
  const canAsk = source !== "smashy" && groups.length > 1;
  const order = (id: string) => groups.findIndex((g) => g.id === id);
  const at = order(bracket.groupId);
  const before = (mine?.parts ?? []).filter((p) => order(p.groupId) < at).sort((a, b) => order(a.groupId) - order(b.groupId));
  const after = (mine?.parts ?? []).filter((p) => order(p.groupId) >= at).sort((a, b) => order(a.groupId) - order(b.groupId));

  // The other brackets' sets arrived: bring the set that sent them to Losers into view (the usual
  // question), else this bracket's first set, without moving the page.
  const row = useRef<HTMLElement>(null);
  const loaded = mine?.parts?.length ?? 0;
  useEffect(() => {
    const el = row.current;
    if (!el || !loaded) return;
    const target = el.querySelector<HTMLElement>("[data-drop]") ?? el.querySelector<HTMLElement>("[data-here]");
    if (target) el.scrollTo({ left: Math.max(0, target.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft - 16), behavior: "auto" });
  }, [loaded]);

  const body = (s: Shown) => (
    <>
      {s.where && <span className="block truncate text-[11px] font-semibold text-muted">{s.where}</span>}
      <span className="block truncate text-[11px] text-muted">{s.round}</span>
      <span className="flex items-baseline gap-1.5">
        {s.state !== "open" && <span className={`font-mono font-bold ${s.state === "won" ? "text-brand" : "text-muted"}`}>{s.score ?? (s.state === "won" ? "W" : "L")}</span>}
        <span className="truncate">{s.opponent ? t("hostbracket.path.vs", { name: s.opponent }) : t("event.tbd")}</span>
      </span>
      {s.toLosers && <span className="block text-[11px] font-semibold text-brand">↓ {t("hostbracket.path.toLosers")}</span>}
    </>
  );
  const chip = "w-44 shrink-0 rounded-xl border bg-panel px-2.5 py-1.5 text-left text-meta transition-opacity hover:opacity-80";
  const elsewhere = (parts: EventPathPart[]) =>
    parts.flatMap((part) =>
      part.steps.map((s) => (
        <Link key={s.setId} href={`${bracketPath(source, eventId, part.groupId)}&q=${encodeURIComponent(name)}`} prefetch={false} data-drop={s.toLosers ? "" : undefined} className={`${chip} border-dashed border-line`}>
          {body({ key: s.setId, where: part.label, round: localRound(s.roundLabel, t), opponent: s.opponent, state: s.state, score: s.score, toLosers: s.toLosers })}
        </Link>
      )),
    );

  return (
    <nav ref={row} aria-label={t("hostbracket.path.title", { name })} className="flex items-stretch gap-1.5 overflow-x-auto px-4 pb-2 pt-2 [scrollbar-width:thin] print:hidden">
      {canAsk && !mine && (
        <button
          type="button"
          disabled={loading}
          onClick={() => startLoading(async () => setOthers({ name, parts: await playerPathElsewhere(source, eventId, bracket.groupId, name).catch(() => null) }))}
          className="chip shrink-0 self-center py-1 text-meta"
        >
          {loading ? t("hostbracket.path.loading") : t("hostbracket.path.others")}
        </button>
      )}
      {elsewhere(before)}
      {steps.map((step) => {
        const { set, me, opponent } = step;
        const done = set.state === "done";
        return (
          <button key={set.id} type="button" data-drop={step.toLosers ? "" : undefined} data-here="" aria-current={focus === set.id ? "true" : undefined} onClick={() => onPick(step)} className={`${chip} ${focus === set.id ? "border-brand ring-2 ring-brand/40" : "border-line"}`}>
            {body({
              key: set.id,
              round: localRound(set.roundLabel, t),
              opponent: opponent?.name ?? null,
              state: !done ? "open" : me.won ? "won" : "lost",
              score: done && me.score !== null && opponent ? scoreLine(me.score, opponent.score) : null,
              toLosers: step.toLosers,
            })}
          </button>
        );
      })}
      {elsewhere(after)}
      {mine && (mine.parts === null || !mine.parts.length) && (
        <span className="shrink-0 self-center text-meta text-muted">{mine.parts === null ? t("hostbracket.path.failed") : t("hostbracket.path.none")}</span>
      )}
    </nav>
  );
}
