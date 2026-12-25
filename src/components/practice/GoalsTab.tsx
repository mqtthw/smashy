"use client";
// Goals (docs/practice-tool-plan.md): free-form, in the player's words, each with an optional cue and link. Ideas
// fill a blank page; once added they're ordinary goals the player edits.
import Icon from "@/components/ui/Icon";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { cleanGoal, GOAL_IDEAS, LIMITS, newId, type Goal } from "@/lib/practice";
import { focusGoal, laterGoals, setFocus } from "@/lib/practiceFocus";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import { FocusCard } from "./Focus";
import { hitSpark } from "@/lib/hitSpark";
import { useDraft } from "./practiceHooks";
import { PracticeLink } from "./shared";

/** Adds a goal (from an idea, a replay stat or a matchup page). False when the list is full. */
export function addGoal(g: { text: string; cue?: string; link?: string }): boolean {
  // Made once, outside the step: a save that's tried again repeats the step, and must not add the goal twice.
  const goal = cleanGoal({ ...g, id: newId(), created: new Date().toISOString() });
  if (!goal) return false;
  let added = false;
  updateDoc((d) => {
    if (d.goals.some((x) => x.id === goal.id)) return d;
    if (d.goals.filter((x) => !x.done).length >= LIMITS.goals || d.goals.length >= LIMITS.goals) return d;
    added = true;
    const next = { ...d, goals: [...d.goals, goal] };
    // The first thing on the list is the focus: there is nothing else to choose between.
    return d.goals.some((x) => !x.done) ? next : setFocus(next, goal.id);
  });
  return added;
}

function GoalForm({ initial, onDone }: { initial?: Goal; onDone: () => void }) {
  const t = useT();
  const [text, setText] = useDraft(initial ? null : "goal.text", initial?.text);
  const [cue, setCue] = useDraft(initial ? null : "goal.cue", initial?.cue);
  const [link, setLink] = useDraft(initial ? null : "goal.link", initial?.link);
  const [full, setFull] = useState(false);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        if (initial) {
          updateDoc((d) => ({ ...d, goals: d.goals.map((g) => (g.id === initial.id ? { ...g, text, cue, link } : g)) }));
          onDone();
        } else if (addGoal({ text, cue, link })) {
          setText("");
          setCue("");
          setLink("");
          setFull(false);
          onDone();
        } else setFull(true);
      }}
    >
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("practice.goals.text")}
        <input className="field" value={text} maxLength={LIMITS.text} required placeholder={t("practice.goals.textPh")} onChange={(e) => setText(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("practice.goals.cue")}
        <input className="field" value={cue} maxLength={LIMITS.cue} placeholder={t("practice.goals.cuePh")} onChange={(e) => setCue(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("practice.goals.link")}
        <input className="field" value={link} maxLength={300} placeholder={t("practice.goals.linkPh")} onChange={(e) => setLink(e.target.value)} />
      </label>
      {full && <p className="text-meta text-danger" role="alert">{t("practice.goals.full", { n: LIMITS.goals })}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-md btn-primary">{initial ? t("practice.goals.save") : t("practice.goals.add")}</button>
        {initial && <button type="button" className="btn btn-md btn-ghost" onClick={onDone}>{t("practice.goals.cancel")}</button>}
      </div>
    </form>
  );
}

function GoalRow({ g, i, count, before, after, isFocus = false }: { g: Goal; i: number; count: number; before?: string; after?: string; isFocus?: boolean }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  // Swaps with the goal shown next to it (round 1625): the one next to it in the plan could be a finished goal, and the
  // arrow then seemed to do nothing. The cursor stays on the goal that moved.
  const move = (by: -1 | 1) => {
    const other = by < 0 ? before : after;
    updateDoc((d) => {
      const goals = [...d.goals];
      const at = goals.findIndex((x) => x.id === g.id);
      const to = goals.findIndex((x) => x.id === other);
      if (at < 0 || to < 0) return d;
      [goals[at], goals[to]] = [goals[to], goals[at]];
      return { ...d, goals };
    });
    requestAnimationFrame(() => {
      const row = document.querySelector(`[data-goal="${g.id}"]`);
      (row?.querySelector<HTMLElement>(`[data-move="${by}"]`) ?? row?.querySelector<HTMLElement>("[data-move]"))?.focus();
    });
  };
  if (editing) return <li className="py-3"><GoalForm initial={g} onDone={() => setEditing(false)} /></li>;
  return (
    <li data-goal={g.id} className="flex items-start gap-3 py-3">
      <input
        type="checkbox"
        className="mt-1 size-5 shrink-0"
        checked={g.done}
        aria-label={`${g.done ? t("practice.goals.reopen") : t("practice.goals.done")}: ${g.text}`}
        onChange={(e) => {
          if (!g.done) hitSpark(e.currentTarget);
          const done = !g.done; // the answer, not "the other way": the step can be repeated when a save is tried again
          updateDoc((d) => ({ ...d, goals: d.goals.map((x) => (x.id === g.id ? { ...x, done } : x)) }));
        }}
      />
      <div className="min-w-0 flex-1">
        <p className={`break-words font-semibold ${g.done ? "text-muted line-through" : ""}`}>{g.text}</p>
        {g.cue && <p className="break-words text-sm text-brand"><Icon name="chevronRight" /> {g.cue}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta [&>*]:min-h-6 [&>*]:min-w-6">
          {g.link && <PracticeLink href={g.link}>{t("practice.goals.open")}</PracticeLink>}
          {!g.done && !isFocus && <button type="button" className="link font-semibold" onClick={() => updateDoc((d) => setFocus(d, g.id))}>{t("practice.focus.pick")}</button>}
          <button type="button" className="link" onClick={() => setEditing(true)}>{t("practice.goals.edit")}</button>
          {!g.done && i > 0 && <button type="button" className="link" data-move={-1} onClick={() => move(-1)}><Icon name="arrowUp" /> <span className="sr-only">{t("practice.goals.up")}</span></button>}
          {!g.done && i < count - 1 && <button type="button" className="link" data-move={1} onClick={() => move(1)}><Icon name="arrowDown" /> <span className="sr-only">{t("practice.goals.down")}</span></button>}
          <button type="button" className="link text-danger" onClick={() => window.confirm(t("practice.routines.deleteAsk", { name: g.text })) && updateDoc((d) => ({ ...d, goals: d.goals.filter((x) => x.id !== g.id) }))}>
            {t("practice.goals.delete")}
          </button>
        </div>
      </div>
    </li>
  );
}

/** Goal ideas by area; `limit` shows only the first few (on Today). */
export function GoalIdeas({ limit }: { limit?: number }) {
  const t = useT();
  const p = usePractice();
  const have = new Set(p.doc.goals.map((g) => g.text));
  const ideas = limit ? GOAL_IDEAS.filter((_, i) => i % 3 === 0).slice(0, limit) : GOAL_IDEAS;
  const groups = [...new Set(ideas.map((i) => i.group))];
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-bold">{t("practice.goals.ideas")}</h3>
      {!limit && <p className="text-meta text-muted">{t("practice.goals.ideasBody")}</p>}
      {groups.map((grp) => (
        <div key={grp} className="flex flex-col gap-1">
          {!limit && <p className="text-meta font-semibold text-muted">{t(grp)}</p>}
          <ul className="flex flex-col gap-1">
            {ideas.filter((i) => i.group === grp).map((i) => {
              const added = have.has(t(i.text));
              return (
                <li key={i.key} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    {t(i.text)} <span className="text-muted">· {t(i.cue)}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline shrink-0"
                    disabled={added}
                    onClick={() => addGoal({ text: t(i.text), cue: t(i.cue), link: i.link })}
                  >
                    {added ? <><Icon name="check" /> {t("practice.goals.have")}</> : <><Icon name="plus" /> {t("practice.goals.add")}</>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default function GoalsTab() {
  const t = useT();
  const p = usePractice();
  const focus = focusGoal(p.doc);
  const later = laterGoals(p.doc);
  const done = p.doc.goals.filter((g) => g.done);
  const toLater = () => document.getElementById("goals")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  return (
    <div className="flex flex-col gap-4">
      <FocusCard
        onSwap={toLater}
        extra={
          focus && (
            <details key={focus.id}>
              <summary className="cursor-pointer text-meta text-muted">{t("practice.focus.edit")}</summary>
              <ul className="mt-1">
                <GoalRow g={focus} i={0} count={1} isFocus />
              </ul>
            </details>
          )
        }
      />
      <section aria-labelledby="goals" className="card flex flex-col gap-2 p-4">
        <h2 id="goals" className="scroll-mt-20 font-bold">{t("practice.focus.later", { n: later.length })}</h2>
        <p className="text-sm text-muted">{t("practice.focus.laterBody")}</p>
        {later.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {later.map((g, i) => <GoalRow key={g.id} g={g} i={i} count={later.length} before={later[i - 1]?.id} after={later[i + 1]?.id} />)}
          </ul>
        ) : (
          !focus && <p className="text-sm text-muted">{t("practice.goals.empty")}</p>
        )}
        <div className="border-t border-line pt-3">
          <GoalForm onDone={() => {}} />
        </div>
        {done.length > 0 && (
          <details className="border-t border-line pt-2">
            <summary className="cursor-pointer text-sm font-semibold">{t("practice.goals.doneList", { n: done.length })}</summary>
            <ul className="flex flex-col divide-y divide-line">
              {done.map((g, i) => <GoalRow key={g.id} g={g} i={i} count={done.length} />)}
            </ul>
          </details>
        )}
      </section>
      <section className="card p-4">
        <GoalIdeas />
      </section>
    </div>
  );
}
