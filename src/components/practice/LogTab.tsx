"use client";
// The log (docs/practice-tool-plan.md): a calendar of the last 12 weeks, counted drills over time, and each
// session. Practice done anywhere else can be added by hand. Numbers, never grades.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useState } from "react";
import { useLang, useT } from "@/lib/i18n/client";
import { calendar, cleanDoc, cleanSession, dayKey, docIsEmpty, drills, drillTrend, LIMITS, matchups, meleeName, newId, type PracticeSession } from "@/lib/practice";
import { deleteSession, importSessions, logSession, updateDoc, usePractice } from "@/lib/practiceStore";
import AddingUp from "./AddingUp";
import { useDraft } from "./practiceHooks";
import { pctText } from "./shared";

/** A small line of a drill's hit rate session by session (0–100%), so progress shows at a glance. */
function Trend({ rates, label }: { rates: number[]; label: string }) {
  if (rates.length < 2) return null;
  const w = 80;
  const h = 20;
  const pts = rates.map((r, i) => `${((i / (rates.length - 1)) * w).toFixed(1)},${(h - 2 - r * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="shrink-0 text-brand">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Shade for a day's minutes: none, a little, some, a lot. */
const shade = (m: number): string => (m <= 0 ? "bg-surface-2" : m < 15 ? "bg-brand/30" : m < 45 ? "bg-brand/60" : "bg-brand");

function AddForm() {
  const t = useT();
  const [what, setWhat] = useDraft("log.what");
  // As typed, so it can be emptied (round 1625): clearing "30" to write 45 used to give 145.
  const [typedMinutes, setMinutes] = useState("30");
  const minutes = Math.max(1, Math.min(720, Math.round(Number(typedMinutes)) || 1));
  const [day, setDay] = useState(() => dayKey(new Date()));
  const [note, setNote] = useDraft("log.note");
  const [failed, setFailed] = useState(false);
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!what.trim() || busy) return;
        setBusy(true);
        setAdded(false);
        const [y, m, d] = day.split("-").map(Number);
        const at = new Date(y, m - 1, d, new Date().getHours(), new Date().getMinutes());
        const ok = await logSession({ id: newId(), startedAt: at.toISOString(), minutes, routine: null, blocks: [{ title: what, minutes, hits: 0, misses: 0 }], note });
        setBusy(false);
        setFailed(!ok);
        setAdded(ok);
        if (ok) {
          setWhat("");
          setNote("");
        }
      }}
    >
      <h3 className="text-sm font-bold">{t("practice.log.addTitle")}</h3>
      <p className="text-meta text-muted">
        {t("practice.log.addBody")} <Link href="/replays" className="link">{t("practice.log.fromReplays")}</Link>
      </p>
      <label className="flex flex-col gap-1 text-sm">
        {t("practice.log.addWhat")}
        <input className="field" value={what} maxLength={LIMITS.name} required placeholder={t("practice.log.addWhatPh")} onChange={(e) => setWhat(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <label className="flex w-28 flex-col gap-1 text-sm">
          {t("practice.log.addMinutes")}
          <input className="field" type="number" min={1} max={720} required value={typedMinutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("practice.log.addDate")}
          <input className="field" type="date" value={day} max={dayKey(new Date())} onChange={(e) => e.target.value && setDay(e.target.value)} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        {t("practice.log.addNote")}
        <textarea className="field" rows={2} value={note} maxLength={LIMITS.sessionNote} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-md btn-primary self-start" disabled={busy}>{t("practice.log.add")}</button>
      {failed && <p className="text-meta text-danger" role="alert">{t("practice.log.failed")}</p>}
      {added && <p className="text-meta text-success" role="status"><Icon name="check" /> {t("practice.run.saved")}</p>}
    </form>
  );
}

export default function LogTab() {
  const t = useT();
  const lang = useLang();
  const p = usePractice();
  const [shown, setShown] = useState(20);
  const [notDeleted, setNotDeleted] = useState<string | null>(null);
  const [imported, setImported] = useState<null | "ok" | "failed" | "bad">(null);
  const weeks = calendar(p.sessions);
  const counted = drills(p.sessions);
  const mus = matchups(p.sessions);
  const dateFmt = new Intl.DateTimeFormat(lang, { weekday: "short", month: "short", day: "numeric" });
  const longFmt = new Intl.DateTimeFormat(lang, { month: "short", day: "numeric" });
  return (
    <div className="flex flex-col gap-4">
      <AddingUp />
      <section aria-labelledby="cal" className="card flex flex-col gap-2 p-4">
        <h2 id="cal" className="font-bold">{t("practice.log.calendar")}</h2>
        <div className="flex gap-1 overflow-x-auto pb-1" role="img" aria-label={t("practice.log.calendar")}>
          {weeks.map((w) => (
            <div key={w[0].key} className="flex flex-col gap-1">
              {w.map((d) => {
                const [y, m, dd] = d.key.split("-").map(Number);
                return (
                  <span
                    key={d.key}
                    title={d.future ? undefined : t("practice.log.calendarDay", { date: longFmt.format(new Date(y, m - 1, dd)), m: d.minutes })}
                    className={`block size-4 rounded-[3px] sm:size-5 ${d.future ? "opacity-0" : shade(d.minutes)}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
        <p className="flex items-center gap-1 text-meta text-muted">
          {t("practice.log.less")}
          {[0, 10, 30, 60].map((m) => <span key={m} className={`inline-block size-3 rounded-[2px] ${shade(m)}`} />)}
          {t("practice.log.more")}
        </p>
      </section>

      {counted.length > 0 && (
        <section aria-labelledby="drills" className="card flex flex-col gap-2 p-4">
          <h2 id="drills" className="font-bold">{t("practice.log.drills")}</h2>
          <ul className="flex flex-col divide-y divide-line text-sm">
            {counted.slice(0, 12).map((d) => (
              <li key={d.title} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <span className="font-semibold">{d.title}</span>
                <span className="flex items-center gap-3">
                  <Trend rates={drillTrend(p.sessions, d.title)} label={t("practice.log.trend", { rates: drillTrend(p.sessions, d.title).map(pctText).join(", ") })} />
                  <span className="tabular-nums text-muted">{t("practice.log.drill", { rate: pctText(d.rate), n: d.reps, recent: pctText(d.recentRate) })}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mus.length > 0 && (
        <section aria-labelledby="matchups" className="card flex flex-col gap-2 p-4">
          <h2 id="matchups" className="font-bold">{t("practice.log.matchups")}</h2>
          <p className="text-meta text-muted">{t("practice.log.matchupsBody")}</p>
          <ul className="flex flex-col divide-y divide-line text-sm">
            {mus.slice(0, 26).map((m) => (
              <li key={m.vs} className="flex items-baseline justify-between gap-2 py-1.5">
                <span className="font-semibold">{meleeName(m.vs)}</span>
                <span className="tabular-nums text-muted">
                  <span className="font-mono text-foreground">{m.wins}–{m.losses}</span> · {pctText(m.wins / (m.wins + m.losses))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="sessions" className="card flex flex-col gap-2 p-4">
        <h2 id="sessions" className="font-bold">{t("practice.log.sessions")}</h2>
        {!p.sessions.length && <p className="text-sm text-muted">{t("practice.log.empty")}</p>}
        <ul className="flex flex-col divide-y divide-line">
          {p.sessions.slice(0, shown).map((s) => (
            <li key={s.id} className="flex flex-col gap-1 py-2.5 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">
                  {s.routine ?? (s.blocks.length === 1 ? s.blocks[0].title : t("practice.log.free"))}
                  <span className="font-normal text-muted"> · {t("practice.log.mins", { n: s.minutes })}</span>
                </span>
                <span className="flex items-center gap-2 text-meta text-muted">
                  {dateFmt.format(new Date(s.startedAt))}
                  <button
                    type="button"
                    className="link text-danger"
                    onClick={() => {
                      if (window.confirm(t("practice.log.deleteAsk"))) void deleteSession(s.id).then((ok) => setNotDeleted(ok ? null : s.id), () => setNotDeleted(s.id));
                    }}
                  >
                    {t("practice.log.delete")}
                  </button>
                </span>
              </div>
              {notDeleted === s.id && <p className="text-meta text-danger" role="alert">{t("practice.log.failed")}</p>}
              {(s.routine || s.blocks.length > 1 || s.blocks.some((b) => b.hits + b.misses > 0)) && (
                <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-meta text-muted">
                  {s.blocks.map((b, i) => (
                    <li key={i}>
                      {b.title}
                      {b.hits + b.misses > 0 && <span className="tabular-nums"> {b.games ? `${b.hits}–${b.misses}` : t("practice.log.count", { hits: b.hits, total: b.hits + b.misses })}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {s.note && <p className="whitespace-pre-line break-words text-muted">{s.note}</p>}
            </li>
          ))}
        </ul>
        {p.sessions.length > shown && (
          <button type="button" className="btn btn-sm btn-outline self-start" onClick={() => setShown((n) => n + 30)}>{t("practice.log.showMore")}</button>
        )}
      </section>

      <section className="card p-4">
        <AddForm />
      </section>

      {/* Everything in one file the player keeps: their plan and log are theirs. */}
      <section className="card flex flex-wrap items-center justify-between gap-2 p-4">
        <p className="text-sm text-muted">{t("practice.backup.body")}</p>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={() => {
            const blob = new Blob([JSON.stringify({ from: "smashy.gg/practice", saved: new Date().toISOString(), plan: p.doc, sessions: p.sessions }, null, 2)], { type: "application/json" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `smashy-practice-${dayKey(new Date())}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          <Icon name="download" /> {t("practice.backup.download")}
        </button>
        <label className="btn btn-sm btn-ghost cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]">
          <Icon name="upload" /> {t("practice.backup.import")}
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const data = JSON.parse(await file.text()) as { plan?: unknown; sessions?: unknown };
                const plan = cleanDoc(data.plan);
                const sessions = (Array.isArray(data.sessions) ? data.sessions : []).map(cleanSession).filter((s): s is PracticeSession => s !== null);
                if (docIsEmpty(plan) && !sessions.length) throw new Error("empty");
                if (!window.confirm(t("practice.backup.confirm", { goals: plan.goals.length, routines: plan.routines.length, sessions: sessions.length }))) return;
                if (!docIsEmpty(plan)) updateDoc(() => plan);
                setImported((await importSessions(sessions)) ? "ok" : "failed");
              } catch {
                setImported("bad");
              }
            }}
          />
        </label>
        {imported && <p className={`w-full text-meta ${imported === "ok" ? "text-success" : "text-danger"}`} role="status">{t(imported === "ok" ? "practice.backup.done" : imported === "bad" ? "practice.backup.bad" : "practice.log.failed")}</p>}
      </section>
    </div>
  );
}
