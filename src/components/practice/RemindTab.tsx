"use client";
// The daily reminder (docs/practice-tool-plan.md): weekdays and a time in the member's own time zone. The database
// sends it as a Smashy notification (and a phone or desktop push where they turned those on), at most once a day,
// and not on days they've already logged practice.
import Link from "next/link";
import { useState } from "react";
import PushToggle from "@/components/push/PushToggle";
import { useLang, useT } from "@/lib/i18n/client";
import { saveRemind, usePractice } from "@/lib/practiceStore";

/** The next moment a reminder could go out (this browser's time zone), or null when off. */
function nextReminder(days: number[], at: string, now = new Date()): Date | null {
  if (!days.length) return null;
  const [h, m] = at.split(":").map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    if (days.includes(d.getDay()) && d > now) return d;
  }
  return null;
}

export default function RemindTab() {
  const t = useT();
  const lang = useLang();
  const p = usePractice();
  const [days, setDays] = useState<number[]>(p.remind.days.length ? p.remind.days : [1, 2, 3, 4, 5]);
  const [at, setAt] = useState(p.remind.at);
  const [status, setStatus] = useState<"idle" | "busy" | "saved" | "off" | "failed" | "noDay">("idle");
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const dayName = (d: number) => new Intl.DateTimeFormat(lang, { weekday: "short" }).format(new Date(2026, 11, 6 + d)); // 2026-12-06 is a Sunday
  const next = nextReminder(p.remind.days, p.remind.at);

  if (!p.userId)
    return (
      <section className="card flex flex-col gap-2 p-4">
        <h2 className="font-bold">{t("practice.remind.title")}</h2>
        <p className="text-sm text-muted">{t("practice.remind.body")}</p>
        <p className="text-sm">
          <Link prefetch={false} href="/signin?next=/practice%23remind" className="link">{t("practice.remind.guest")}</Link>
        </p>
      </section>
    );

  const save = async (on: boolean) => {
    if (on && !days.length) return setStatus("noDay");
    setStatus("busy");
    const ok = await saveRemind({ days: on ? [...days].sort() : [], at, timezone: zone });
    setStatus(!ok ? "failed" : on ? "saved" : "off");
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="remind" className="card flex flex-col gap-3 p-4">
        <h2 id="remind" className="font-bold">{t("practice.remind.title")}</h2>
        <p className="text-sm text-muted">{t("practice.remind.body")}</p>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-sm font-semibold">{t("practice.remind.days")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <label key={d} className="chip">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={days.includes(d)}
                  onChange={(e) => setDays((xs) => (e.target.checked ? [...xs, d] : xs.filter((x) => x !== d)))}
                />
                {dayName(d)}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex w-40 flex-col gap-1 text-sm font-semibold">
          {t("practice.remind.at")}
          <input className="field" type="time" step={900} max="23:00" value={at} onChange={(e) => e.target.value && setAt(e.target.value.slice(0, 5) > "23:00" ? "23:00" : e.target.value.slice(0, 5))} />
        </label>
        <p className="text-meta text-muted">{t("practice.remind.zone", { zone })}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-md btn-primary" disabled={status === "busy"} onClick={() => void save(true)}>{t("practice.remind.save")}</button>
          {p.remind.days.length > 0 && (
            <button type="button" className="btn btn-md btn-ghost" disabled={status === "busy"} onClick={() => void save(false)}>{t("practice.remind.off")}</button>
          )}
        </div>
        <p className="text-sm" role="status">
          {status === "failed" ? (
            <span className="text-danger">{t("practice.remind.failed")}</span>
          ) : status === "noDay" ? (
            <span className="text-danger">{t("practice.remind.pickDay")}</span>
          ) : next ? (
            t("practice.remind.saved", { when: new Intl.DateTimeFormat(lang, { weekday: "long", hour: "numeric", minute: "2-digit" }).format(next) })
          ) : (
            <span className="text-muted">{t("practice.remind.isOff")}</span>
          )}
        </p>
      </section>
      <section className="card flex flex-col gap-2 p-4">
        <p className="text-sm">{t("practice.remind.push")}</p>
        <PushToggle compact />
      </section>
    </div>
  );
}
