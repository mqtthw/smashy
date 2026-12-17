"use client";
// Break mode (lib/practiceBreak.ts): a quiet line to start one, a banner while on it, and a welcome back.
import { useState } from "react";
import { useLang, useT } from "@/lib/i18n/client";
import { endBreak, onBreak, startBreak } from "@/lib/practiceBreak";
import { saveRemind, updateDoc, usePractice } from "@/lib/practiceStore";

/** The banner while on a break, and the welcome after. Shows nothing otherwise. */
export function BreakBanner() {
  const t = useT();
  const lang = useLang();
  const p = usePractice();
  const [back, setBack] = useState<"" | "plain" | "remind">("");
  const b = onBreak(p.doc);
  if (!b) return back ? <p className="card border-brand/50 p-3 text-sm font-semibold" role="status">{t("practice.break.welcome")}{back === "remind" ? ` ${t("practice.break.remindBack")}` : ""}</p> : null;
  return (
    <div className="card flex flex-wrap items-center justify-between gap-2 p-3" role="status">
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{t("practice.break.on", { when: new Intl.DateTimeFormat(lang, { month: "short", day: "numeric" }).format(new Date(b.from)) })}</p>
        <p className="text-muted">{t("practice.break.onBody")}</p>
      </div>
      <button
        type="button"
        className="btn btn-sm btn-primary"
        onClick={() => {
          updateDoc((d) => endBreak(d));
          // The reminder that was on before the break goes back on.
          const restore = p.userId && b.days.length && b.at;
          setBack(restore ? "remind" : "plain");
          if (restore) void saveRemind({ days: b.days, at: b.at, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || p.remind.timezone });
        }}
      >
        {t("practice.break.back")}
      </button>
    </div>
  );
}

/** The quiet way in, at the bottom of Today. */
export function BreakStart() {
  const t = useT();
  const p = usePractice();
  const [open, setOpen] = useState(false);
  if (onBreak(p.doc)) return null;
  if (!open) return <button type="button" className="link self-start text-meta text-muted" onClick={() => setOpen(true)}>{t("practice.break.start")}</button>;
  return (
    <section className="card flex flex-col gap-2 p-4">
      <h2 className="font-bold">{t("practice.break.start")}</h2>
      <p className="text-sm text-muted">{t("practice.break.startBody")}</p>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-md btn-primary"
          onClick={() => {
            updateDoc((d) => startBreak(d, p.remind));
            if (p.userId && p.remind.days.length) void saveRemind({ ...p.remind, days: [] });
            setOpen(false);
          }}
        >
          {t("practice.break.go")}
        </button>
        <button type="button" className="btn btn-md btn-ghost" onClick={() => setOpen(false)}>{t("practice.goals.cancel")}</button>
      </div>
    </section>
  );
}
