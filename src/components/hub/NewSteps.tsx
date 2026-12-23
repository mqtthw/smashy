"use client";
// Ticking off the New players page's steps (round 1625). Kept in this browser only, like the Arcade's best scores:
// nothing is sent to Smashy, and guests can use it.
import Icon from "@/components/ui/Icon";
import { useT } from "@/lib/i18n/client";
import { hitSpark } from "@/lib/hitSpark";
import { useStoredState } from "@/lib/useStoredState";

function useSteps(): [string[], (id: string, on: boolean) => void] {
  const [stored, store] = useStoredState("new.steps", "");
  const done = stored.split(",").filter(Boolean);
  return [done, (id, on) => store([...done.filter((d) => d !== id), ...(on ? [id] : [])].join(","))];
}

/** The step's number, or a tick once it's done. */
export function StepNumber({ id, num }: { id: string; num: number }) {
  const done = useSteps()[0].includes(id);
  return <span aria-hidden="true" className="path-num">{done ? <Icon name="check" /> : num}</span>;
}

/** "Done", at the end of a step. */
export function StepDone({ id, title }: { id: string; title: string }) {
  const t = useT();
  const [done, set] = useSteps();
  const on = done.includes(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      className="chip self-end"
      onClick={(e) => {
        if (!on) hitSpark(e.currentTarget);
        set(id, !on);
      }}
    >
      {on && <Icon name="check" />}
      {t("practice.goals.done")}
      <span className="sr-only"> · {title}</span>
    </button>
  );
}

/** One bar per step, filled when it's done. */
export function StepProgress({ ids }: { ids: string[] }) {
  const t = useT();
  const [done] = useSteps();
  const n = ids.filter((id) => done.includes(id)).length;
  return (
    <div role="img" aria-label={t("people.profile.doneOf", { done: n, total: ids.length })} className="mb-3 mt-1 flex gap-1.5">
      {ids.map((id) => (
        <span key={id} className={`h-1.5 flex-1 -skew-x-12 transition-colors ${done.includes(id) ? "bg-success" : "bg-[var(--plane-3)]"}`} />
      ))}
    </div>
  );
}
