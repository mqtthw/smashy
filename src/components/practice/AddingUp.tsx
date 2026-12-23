"use client";
// "How it's adding up" at the top of the Log (lib/practice.ts addingUp): the player's own totals, the focuses they
// finished or set aside, counted drills from first session to latest, and where the time went.
import Icon from "@/components/ui/Icon";
import { useLang, useT } from "@/lib/i18n/client";
import { addingUp } from "@/lib/practice";
import { focusDay, focusGoal } from "@/lib/practiceFocus";
import { usePractice } from "@/lib/practiceStore";
import { pctText } from "./shared";

const DAY = 86_400_000;

export default function AddingUp() {
  const t = useT();
  const lang = useLang();
  const p = usePractice();
  const sum = addingUp(p.sessions);
  const now = focusGoal(p.doc);
  const past = [...p.doc.focusLog].reverse().slice(0, 8);
  if (!sum.sessions && !past.length && !now) return null;
  const amount = sum.minutes >= 60 ? t("practice.sum.hm", { h: Math.floor(sum.minutes / 60), m: sum.minutes % 60 }) : t("practice.log.mins", { n: sum.minutes });
  const most = Math.max(1, ...sum.time.map((x) => x.minutes));
  return (
    <section aria-labelledby="sum" className="card flex flex-col gap-3 p-4">
      <h2 id="sum" className="font-bold">{t("practice.sum.title")}</h2>
      {sum.sessions > 0 && (
        <p className="text-sm">
          <span className="text-lg font-bold tabular-nums">{amount}</span>{" "}
          <span className="text-muted">{t("practice.sum.total", { n: sum.sessions, d: sum.days, date: new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", year: "numeric" }).format(new Date(sum.since)) })}</span>
        </p>
      )}
      {(now || past.length > 0) && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-bold">{t("practice.sum.focuses")}</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {now && (
              <li className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="min-w-0 break-words font-semibold"><Icon name="chevronRight" /> {now.text}</span>
                <span className="text-meta text-brand">{t("practice.sum.now", { n: focusDay(p.doc) })}</span>
              </li>
            )}
            {past.map((f) => (
              <li key={`${f.from}${f.text}`} className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="min-w-0 break-words">{f.done ? <Icon name="check" /> : <Icon name="ring" />} {f.text}</span>
                <span className="text-meta text-muted">
                  {t("practice.sum.days", { n: Math.max(1, Math.round((Date.parse(f.to) - Date.parse(f.from)) / DAY)) })}
                  {!f.done && ` · ${t("practice.sum.aside")}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {sum.drills.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-bold">{t("practice.sum.drills")}</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {sum.drills.map((d) => (
              <li key={d.title} className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="min-w-0 break-words">{d.title}</span>
                <span className="tabular-nums">
                  <span className="text-muted">{pctText(d.first)}</span> <Icon name="arrowRight" /> <span className="font-bold">{pctText(d.latest)}</span> <span className="text-meta text-muted">{t("practice.sum.over", { n: d.sessions })}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {sum.time.length > 1 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-bold">{t("practice.sum.time")}</h3>
          <ul className="flex flex-col gap-1.5 text-sm">
            {sum.time.map((x) => (
              <li key={x.title} className="flex flex-col gap-0.5">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate">{x.title}</span>
                  <span className="shrink-0 text-meta tabular-nums text-muted">{t("practice.log.mins", { n: x.minutes })}</span>
                </span>
                <span className="block h-1.5 rounded-[1px] fighter-stat-fill" style={{ width: `${Math.max(4, (x.minutes / most) * 100)}%` }} aria-hidden="true" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
