"use client";
// One thing at a time (lib/practiceFocus.ts): the week's focus shown large, the weekly "keep going or swap?", and
// the after-a-tournament helper that turns what went wrong into one focus, a Later list and a short routine.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { LIMITS } from "@/lib/practice";
import { finishFocus, focusCheckDue, focusDay, focusGoal, keepFocus, laterGoals, planAfterTournament, TROUBLES, type AfterPlan } from "@/lib/practiceFocus";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import { hitSpark } from "@/lib/hitSpark";
import { PracticeLink } from "./shared";

/** The focus, large. `onSwap`: where the Later list is (the Goals tab), for "Swap" and for picking when there's none. */
export function FocusCard({ onSwap, extra }: { onSwap?: () => void; extra?: React.ReactNode }) {
  const t = useT();
  const p = usePractice();
  const [helping, setHelping] = useState(false);
  const [finished, setFinished] = useState<string | null>(null);
  const g = focusGoal(p.doc);
  const later = laterGoals(p.doc).length;
  const due = focusCheckDue(p.doc);
  return (
    <section aria-labelledby="focus" className="card card-cut flex flex-col gap-2 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="focus" className="font-bold">{t("practice.focus.title")}</h2>
        {g && <span className="text-meta text-muted">{t("practice.focus.day", { n: focusDay(p.doc) })}</span>}
      </div>
      {g ? (
        <>
          <p className="break-words text-3xl font-bold leading-tight text-balance">{g.text}</p>
          {g.cue && <p className="break-words text-lg"><Icon name="chevronRight" /> {g.cue}</p>}
          {due && (
            <div className="flex flex-wrap items-center gap-2 card p-2 text-sm" role="status">
              <span className="min-w-0 flex-1">{t("practice.focus.check")}</span>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => updateDoc((d) => keepFocus(d))}>{t("practice.focus.keep")}</button>
              {later > 0 && onSwap && <button type="button" className="btn btn-sm btn-outline" onClick={onSwap}>{t("practice.focus.swap")}</button>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta">
            {g.link && <PracticeLink href={g.link}>{t("practice.goals.open")}</PracticeLink>}
            <button
              type="button"
              className="link"
              onClick={(e) => {
                hitSpark(e.currentTarget);
                setFinished(g.text);
                updateDoc((d) => finishFocus(d));
              }}
            >
              <Icon name="check" /> {t("practice.focus.finish")}
            </button>
            {later > 0 && onSwap && !due && <button type="button" className="link" onClick={onSwap}>{t("practice.focus.swap")}</button>}
          </div>
        </>
      ) : (
        <>
          {finished && <p className="cheer text-sm" role="status"><Icon name="check" /> {t("practice.focus.finished", { what: finished })}</p>}
          <p className="text-sm text-muted">{later ? t("practice.focus.none") : t("practice.focus.noneEmpty")}</p>
          {later > 0 && onSwap && <button type="button" className="btn btn-sm btn-outline self-start" onClick={onSwap}>{t("practice.focus.choose")}</button>}
        </>
      )}
      {extra}
      {helping ? (
        <AfterTournament onClose={() => setHelping(false)} />
      ) : (
        <button type="button" className="link self-start text-sm" onClick={() => setHelping(true)}>{t("practice.after.open")}</button>
      )}
    </section>
  );
}

/** Three small steps: tick what went wrong, pick one, see the plan. */
export function AfterTournament({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [picks, setPicks] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [focus, setFocus] = useState("");
  const [step, setStep] = useState<"tick" | "pick" | "done">("tick");
  const [plan, setPlan] = useState<AfterPlan | null>(null);
  const [full, setFull] = useState(false);
  const all = [...TROUBLES.filter((tr) => picks.includes(tr.key)).map((tr) => ({ key: tr.key, name: t(tr.name) })), ...(own.trim() ? [{ key: "own", name: own.trim() }] : [])];

  const make = (key: string) => {
    let made: AfterPlan | null = null;
    updateDoc((d) => {
      made = planAfterTournament(d, picks, own, key, t);
      return made ? made.doc : d;
    });
    setPlan(made);
    setFull(!made);
    if (made) setStep("done");
  };

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {step === "tick" && (
        <>
          <div>
            <h3 className="font-bold">{t("practice.after.title")}</h3>
            <p className="text-sm text-muted">{t("practice.after.body")}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TROUBLES.map((tr) => (
              <label key={tr.key} className="chip">
                <input type="checkbox" className="sr-only" checked={picks.includes(tr.key)} onChange={() => setPicks((now) => (now.includes(tr.key) ? now.filter((k) => k !== tr.key) : [...now, tr.key]))} />
                {t(tr.name)}
              </label>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t("practice.after.own")}
            <input className="field" value={own} maxLength={LIMITS.text} placeholder={t("practice.after.ownPh")} onChange={(e) => setOwn(e.target.value)} />
          </label>
          {full && <p className="text-meta text-danger" role="alert">{t("practice.after.full")}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-md btn-primary"
              disabled={!all.length}
              onClick={() => {
                if (all.length === 1) return make(all[0].key);
                setFocus(all[0].key);
                setStep("pick");
              }}
            >
              {all.length === 1 ? t("practice.after.make") : t("practice.after.next")}
            </button>
            <button type="button" className="btn btn-md btn-ghost" onClick={onClose}>{t("practice.goals.cancel")}</button>
          </div>
        </>
      )}
      {step === "pick" && (
        <>
          <div>
            <h3 className="font-bold">{t("practice.after.pickTitle")}</h3>
            <p className="text-sm text-muted">{t("practice.after.pickBody")}</p>
          </div>
          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={t("practice.after.pickTitle")}>
            {all.map((x) => (
              <label key={x.key} className="flex cursor-pointer items-center gap-2 card px-3 py-2 text-sm font-semibold has-[:checked]:shadow-[inset_3px_0_0_var(--select)]">
                <input type="radio" name="after-focus" className="size-4" checked={focus === x.key} onChange={() => setFocus(x.key)} />
                <span className="min-w-0 break-words">{x.name}</span>
              </label>
            ))}
          </div>
          {full && <p className="text-meta text-danger" role="alert">{t("practice.after.full")}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn btn-md btn-primary" onClick={() => make(focus)}>{t("practice.after.make")}</button>
            <button type="button" className="btn btn-md btn-ghost" onClick={() => setStep("tick")}>{t("practice.after.back")}</button>
          </div>
        </>
      )}
      {step === "done" && plan && (
        <div className="flex flex-col gap-2" role="status">
          <h3 className="font-bold"><Icon name="check" /> {t("practice.after.doneTitle", { what: plan.focus })}</h3>
          <ul className="flex flex-col gap-1 text-sm text-muted">
            {plan.parked > 0 && <li>{t("practice.after.parked", { n: plan.parked })}</li>}
            {plan.skipped > 0 && <li>{t("practice.after.skipped", { n: plan.skipped })}</li>}
            {plan.routine && <li>{plan.days > 0 ? t("practice.after.routineDays", { name: plan.routine.name }) : t("practice.after.routineMade", { name: plan.routine.name })}</li>}
          </ul>
          <div className="flex flex-wrap gap-2">
            {plan.routine && <Link href={`/practice/session?start=${plan.routine.id}`} className="btn btn-md btn-primary"><Icon name="triangleRight" /> {t("practice.after.start")}</Link>}
            <button type="button" className="btn btn-md btn-ghost" onClick={onClose}>{t("practice.after.close")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
