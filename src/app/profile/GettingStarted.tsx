"use client";
// The "Getting started" steps on your profile (round 1625): each open step is a full-width row to tap, and a step
// finished since the last look lands with a small spark. What was done last time is kept for this tab only.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { showToast } from "@/components/ui/Toaster";
import { hitSpark } from "@/lib/hitSpark";

export type Step = { key: string; label: string; href: string; done: boolean };

export default function GettingStarted({ userId, title, count, steps, allSet }: { userId: string; title: string; count: string; steps: Step[]; allSet: string }) {
  const list = useRef<HTMLUListElement>(null);
  const doneKeys = steps.filter((s) => s.done).map((s) => s.key).join(",");
  const none = steps.length === 0;
  useEffect(() => {
    const store = `smashy-started:${userId}`;
    try {
      const before = window.sessionStorage.getItem(store);
      if (none) {
        // The list goes once everything is done: say so, once.
        if (before !== null) showToast(allSet);
        window.sessionStorage.removeItem(store);
        return;
      }
      window.sessionStorage.setItem(store, doneKeys);
      if (before === null) return;
      const seen = before.split(",");
      for (const key of doneKeys.split(",")) {
        if (!key || seen.includes(key)) continue;
        const tick = list.current?.querySelector(`[data-step="${key}"]`);
        tick?.classList.add("hit-pop");
        hitSpark(tick);
      }
    } catch {} // no storage: no celebration
  }, [userId, doneKeys, none, allSet]);

  if (none) return null;
  return (
    <section aria-labelledby="getting-started" className="card flex flex-col gap-2 p-4">
      <h2 id="getting-started" className="font-bold">{title} <span className="text-meta font-normal text-muted">{count}</span></h2>
      <ul ref={list} className="-mx-2 flex flex-col">
        {steps.map((s) => (
          <li key={s.key}>
            {s.done ? (
              <span className="flex min-h-10 items-center gap-3 px-2 text-muted">
                <span data-step={s.key} className="flex h-5 w-5 shrink-0 items-center justify-center text-success"><Icon name="check" /></span>
                <span className="line-through">{s.label}</span>
              </span>
            ) : (
              <Link href={s.href} className="flex min-h-10 items-center gap-3 rounded-[3px] px-2 py-1.5 font-semibold hover:bg-surface">
                <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-[3px] border-2 border-line-strong" />
                <span className="min-w-0 flex-1">{s.label}</span>
                <Icon name="chevronRight" className="text-muted" />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
