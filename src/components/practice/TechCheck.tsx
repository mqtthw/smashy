"use client";
// The tech check on the Replays page (lib/techCheck.ts, round 1388; "Tech skill" with more moves, round 1389): the tech the replays count, the latest day next to
// earlier ones, and "Work on this", which makes it the practice focus with a short routine (the same plan as the
// after-a-tournament helper). Counts only; the player picks.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { planAfterTournament, type AfterPlan } from "@/lib/practiceFocus";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import type { ReplayGame } from "@/lib/slippiStats";
import { perGame, rate, techCheck, type TechKey, type TechLine } from "@/lib/techCheck";

const LABEL = {
  lcancel: "practice.techCheck.lcancel",
  wavedash: "practice.techCheck.wavedash",
  waveland: "practice.techCheck.waveland",
  ledgedash: "practice.techCheck.ledgedash",
  waveshine: "practice.techCheck.waveshine",
  multishine: "practice.techCheck.multishine",
  tech: "practice.techCheck.tech",
  wallTech: "practice.techCheck.wallTech",
} as const;

export default function TechCheck({ games, me }: { games: ReplayGame[]; me: string }) {
  const t = useT();
  const p = usePractice();
  const check = useMemo(() => techCheck(games, me), [games, me]);
  const [plan, setPlan] = useState<AfterPlan | null>(null);
  const [full, setFull] = useState(false);
  if (!check || !check.lines.length) return null;

  const work = (trouble: string) => {
    let made: AfterPlan | null = null;
    updateDoc((d) => {
      made = planAfterTournament(d, [trouble], "", trouble, t);
      return made ? made.doc : d;
    });
    setPlan(made);
    setFull(!made);
  };
  // Two lines can lead to the same trouble (techs and wall techs): one button each is enough.
  const firstFor = new Map<string, TechKey>();
  for (const l of check.lines) if (!firstFor.has(l.trouble)) firstFor.set(l.trouble, l.key);

  return (
    <section aria-labelledby="tech-check" className="card flex flex-col gap-3 p-4">
      <div>
        <h2 id="tech-check" className="font-bold">{t("practice.techCheck.title")}</h2>
        <p className="text-sm text-muted">{t("practice.techCheck.body")}</p>
      </div>
      <p className="text-meta font-semibold text-muted">
        {check.day ? t("practice.techCheck.now", { n: check.games }) : t("practice.techCheck.all", { n: check.games })}
      </p>
      <ul className="flex flex-col divide-y divide-line text-sm">
        {check.lines.map((l) => {
          return (
            <li key={l.key} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{t(LABEL[l.key])}</span>
                <Numbers l={l} />
              </span>
              {firstFor.get(l.trouble) === l.key && !plan && (
                <button type="button" className="btn btn-sm btn-ghost self-start" disabled={!p.ready} onClick={() => work(l.trouble)}>
                  {t("practice.techCheck.work")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {check.spread && <p className="text-sm text-muted">{t("practice.techCheck.spread", { in: check.spread.in, away: check.spread.away, neutral: check.spread.neutral })}</p>}
      {full && <p className="text-meta text-danger" role="alert">{t("practice.techCheck.full")}</p>}
      {plan && (
        <div className="flex flex-col gap-2 border-t border-line pt-3" role="status">
          <p className="font-bold"><Icon name="check" /> {t("practice.after.doneTitle", { what: plan.focus })}</p>
          {plan.routine && <p className="text-sm text-muted">{plan.days > 0 ? t("practice.after.routineDays", { name: plan.routine.name }) : t("practice.after.routineMade", { name: plan.routine.name })}</p>}
          <div className="flex flex-wrap gap-2">
            {plan.routine && <Link href={`/practice/session?start=${plan.routine.id}`} className="btn btn-md btn-primary"><Icon name="triangleRight" /> {t("practice.after.start")}</Link>}
            <Link href="/practice" className="btn btn-md btn-ghost">{t("practice.techCheck.open")}</Link>
          </div>
        </div>
      )}
    </section>
  );
}

/** A line's numbers: "85% 229 of 270 · earlier days: 80%", or "2.4 a game · earlier days: 1.9 a game". */
function Numbers({ l }: { l: TechLine }) {
  const t = useT();
  const fmt = (n: number | null) => (n === null ? "–" : n.toLocaleString(undefined, { maximumFractionDigits: 1 }));
  if (l.kind === "perGame") {
    return (
      <>
        <span className="tabular-nums">{t("practice.techCheck.perGame", { n: fmt(perGame(l.now)) })}</span>
        {l.before && <span className="tabular-nums text-meta text-muted">· {t("practice.techCheck.beforeGame", { n: fmt(perGame(l.before)) })}</span>}
      </>
    );
  }
  return (
    <>
      <span className="tabular-nums">{rate(l.now)}%</span>
      <span className="tabular-nums text-meta text-muted">{t("practice.techCheck.count", { made: l.now.made, total: l.now.total })}</span>
      {l.avgFrames != null && <span className="tabular-nums text-meta text-muted">· {t("practice.techCheck.avgLeft", { n: fmt(l.avgFrames) })}</span>}
      {l.before && <span className="tabular-nums text-meta text-muted">· {t("practice.techCheck.before", { p: rate(l.before) ?? 0 })}</span>}
    </>
  );
}
