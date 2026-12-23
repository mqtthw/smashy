"use client";

import Icon from "@/components/ui/Icon";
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
  const failed = !!mine && mine.parts === null; // couldn't be read: the button stays, to ask again
  const canAsk = source !== "smashy" && groups.length > 1;
  const order = (id: string) => groups.findIndex((g) => g.id === id);
  const at = order(bracket.groupId);
  const before = (mine?.parts ?? []).filter((p) => order(p.groupId) < at).sort((a, b) => order(a.groupId) - order(b.groupId));
  const after = (mine?.parts ?? []).filter((p) => order(p.groupId) >= at).sort((a, b) => order(a.groupId) - order(b.groupId));

  // The other brackets' sets arrived: bring the set that sent them to Losers into view (the usual
  // question), else this bracket's first set, without moving the page.
  const row = useRef<HTMLElement>(null);
  const loaded = mine?.parts?.length ?? 0;
  // The button goes once it has answered: the focus moves to the row, not to the top of the page (round 1625).
  const asked = useRef(false);
  useEffect(() => {
    if (!mine || failed || !asked.current) return;
    asked.current = false;
    if (document.activeElement === document.body) row.current?.focus({ preventScroll: true });
  }, [mine, failed]);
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
        {s.state !== "open" && <span className={`font-bold tabular-nums ${s.state === "won" ? "text-foreground" : "text-muted"}`}>{s.score ?? (s.state === "won" ? "W" : "L")}</span>}
        <span className="truncate">{s.opponent ? t("hostbracket.path.vs", { name: s.opponent }) : t("event.tbd")}</span>
      </span>
      {s.toLosers && <span className="block text-[11px] font-semibold text-danger"><Icon name="arrowDown" /> {t("hostbracket.path.toLosers")}</span>}
    </>
  );
  const chip = "bk-step";
  const elsewhere = (parts: EventPathPart[]) =>
    parts.flatMap((part) =>
      part.steps.map((s) => (
        <Link key={s.setId} href={`${bracketPath(source, eventId, part.groupId)}&q=${encodeURIComponent(name)}`} prefetch={false} data-drop={s.toLosers ? "" : undefined} className={`${chip} bk-step-far`}>
          {body({ key: s.setId, where: part.label, round: localRound(s.roundLabel, t), opponent: s.opponent, state: s.state, score: s.score, toLosers: s.toLosers })}
        </Link>
      )),
    );

  return (
    <nav ref={row} tabIndex={-1} aria-label={t("hostbracket.path.title", { name })} className="flex items-stretch gap-1.5 overflow-x-auto px-4 pb-2 pt-2 [scrollbar-width:thin] print:hidden">
      {failed && <span role="alert" className="shrink-0 self-center text-meta text-muted">{t("hostbracket.path.failed")}</span>}
      {canAsk && (!mine || failed) && (
        <button
          type="button"
          aria-disabled={loading}
          onClick={(e) => {
            if (loading) return;
            asked.current = document.activeElement === e.currentTarget;
            startLoading(async () => setOthers({ name, parts: await playerPathElsewhere(source, eventId, bracket.groupId, name).catch(() => null) }));
          }}
          className="chip shrink-0 self-center py-1 text-meta"
        >
          {loading ? t("hostbracket.path.loading") : failed ? t("browse.tryAgain") : t("hostbracket.path.others")}
        </button>
      )}
      {elsewhere(before)}
      {steps.map((step) => {
        const { set, me, opponent } = step;
        const done = set.state === "done";
        return (
          <button key={set.id} type="button" data-drop={step.toLosers ? "" : undefined} data-here="" aria-current={focus === set.id ? "true" : undefined} onClick={() => onPick(step)} className={chip} data-state={!done ? undefined : me.won ? "won" : "lost"}>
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
      {mine?.parts && !mine.parts.length && <span role="status" className="shrink-0 self-center text-meta text-muted">{t("hostbracket.path.none")}</span>}
    </nav>
  );
}
