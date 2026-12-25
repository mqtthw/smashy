"use client";
// The glance window (docs/practice-tool-plan.md): small enough to sit beside Dolphin or on a phone propped by the
// setup. The goal cues big, a notes pad for between games (saved as you type), and the running session, if any.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { LIMITS } from "@/lib/practice";
import { blockMs, useLive } from "@/lib/practiceLive";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import GameTracker from "./GameTracker";
import { useCoversPage } from "./practiceHooks";
import { clock, Cues, popOut } from "./shared";

export default function PracticeGlance() {
  const t = useT();
  const p = usePractice();
  const live = useLive();
  const [now, setNow] = useState(0); // set in the browser: the page is built ahead of time, with no clock
  const [scratch, setScratch] = useState<string | null>(null);
  const cover = useRef<HTMLDivElement>(null);
  useCoversPage(cover);
  useEffect(() => {
    if (!live) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [live]);

  const block = live?.blocks[live.index];
  const spent = live ? blockMs(live, live.index, now) : 0;
  const limit = block ? block.minutes * 60000 : 0;
  return (
    <div ref={cover} className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-sm font-bold text-muted">{t("practice.cues.title")}</h1>
          <Link href="/practice" className="text-meta link">{t("practice.glance.full")}</Link>
        </div>
        {p.ready ? <Cues goals={p.doc.goals} big /> : <p className="text-muted" role="status">{t("practice.loading")}</p>}

        {live && block ? (
          <button type="button" onClick={() => popOut("/practice/session")} className="card flex items-center justify-between gap-2 p-3 text-left">
            <span className="min-w-0 truncate text-sm font-semibold">{block.title}</span>
            <span className={`font-mono text-2xl font-bold tabular-nums ${limit && spent >= limit ? "text-warning" : live.since === null ? "text-muted" : ""}`}>
              {limit ? (spent >= limit ? `+${clock(spent - limit)}` : clock(limit - spent)) : clock(spent)}
            </span>
          </button>
        ) : (
          <p className="text-meta text-muted">
            {t("practice.glance.noSession")}{" "}
            <button type="button" className="link" onClick={() => popOut("/practice/session")}>{t("practice.openTimer")}</button>
          </p>
        )}

        <GameTracker live={live} compact />

        <label className="flex flex-1 flex-col gap-1 text-sm font-bold text-muted">
          {t("practice.glance.scratch")}
          <textarea
            className="field min-h-40 flex-1 font-normal text-foreground"
            maxLength={LIMITS.scratch}
            placeholder={t("practice.glance.scratchPh")}
            // Not before the plan is here: words typed over an empty box would replace the notes already saved.
            readOnly={!p.ready}
            aria-busy={!p.ready}
            value={scratch ?? p.doc.scratch}
            onChange={(e) => {
              const words = e.target.value;
              setScratch(words);
              updateDoc((d) => ({ ...d, scratch: words }));
            }}
            onBlur={() => setScratch(null)}
          />
        </label>
      </div>
    </div>
  );
}
