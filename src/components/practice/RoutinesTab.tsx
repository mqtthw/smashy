"use client";
// Routines (docs/practice-tool-plan.md): lists of timed blocks the player writes, or starts from a starting point
// and changes. The timer runs them.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { useLang, useT } from "@/lib/i18n/client";
import { cleanRoutine, decodeRoutine, encodeRoutine, LIMITS, newId, STARTERS, type Block, type Routine } from "@/lib/practice";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import Guides from "./Guides";
import { SharedWeekCard, ShareWeekButton } from "./WeekShare";
import { keepDraft, readDraft } from "./practiceHooks";
import { PracticeLink, routineMinutes } from "./shared";

/** The routine being written, kept until it's saved or cancelled (round 1625): another tab used to throw it away. */
const DRAFT = "routine";
const readRoutineDraft = (): Routine | null => {
  const r = readDraft<Routine>(DRAFT);
  return r && typeof r.id === "string" && typeof r.name === "string" && Array.isArray(r.blocks) ? r : null;
};

const blankBlock = (): Block => ({ id: newId(), title: "", minutes: 5, note: "", link: "", count: false });

/** Saves a routine (new or changed). False when there are already as many as allowed. */
function saveRoutine(r: Routine): boolean {
  const clean = cleanRoutine(r);
  if (!clean) return false;
  let ok = false;
  updateDoc((d) => {
    const at = d.routines.findIndex((x) => x.id === clean.id);
    if (at >= 0) {
      ok = true;
      return { ...d, routines: d.routines.map((x) => (x.id === clean.id ? clean : x)) };
    }
    if (d.routines.length >= LIMITS.routines) return d;
    ok = true;
    return { ...d, routines: [...d.routines, clean] };
  });
  return ok;
}

function Editor({ initial, onDone }: { initial: Routine; onDone: () => void }) {
  const t = useT();
  const [r, setR] = useState<Routine>(initial);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (r !== initial) keepDraft(DRAFT, r);
  }, [r, initial]);
  const setBlock = (id: string, patch: Partial<Block>) => setR((x) => ({ ...x, blocks: x.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const move = (i: number, by: -1 | 1) =>
    setR((x) => {
      const blocks = [...x.blocks];
      const to = i + by;
      if (to < 0 || to >= blocks.length) return x;
      [blocks[i], blocks[to]] = [blocks[to], blocks[i]];
      return { ...x, blocks };
    });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const kept = { ...r, blocks: r.blocks.filter((b) => b.title.trim()) };
        if (!kept.name.trim() || !kept.blocks.length) return setProblem(t("practice.routines.needName"));
        if (!saveRoutine(kept)) return setProblem(t("practice.routines.full", { n: LIMITS.routines }));
        onDone();
      }}
    >
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t("practice.routines.name")}
        <input className="field" value={r.name} maxLength={LIMITS.name} required placeholder={t("practice.routines.namePh")} onChange={(e) => setR({ ...r, name: e.target.value })} />
      </label>
      <ol className="flex flex-col gap-3">
        {r.blocks.map((b, i) => (
          <li key={b.id} className="flex flex-col gap-2 card p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-meta font-semibold text-muted">{t("practice.routines.block", { n: i + 1 })}</span>
              <span className="flex gap-1">
                <button type="button" className="btn btn-sm btn-ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("practice.goals.up")}><Icon name="arrowUp" /></button>
                <button type="button" className="btn btn-sm btn-ghost" disabled={i === r.blocks.length - 1} onClick={() => move(i, 1)} aria-label={t("practice.goals.down")}><Icon name="arrowDown" /></button>
                <button type="button" className="btn btn-sm btn-ghost text-danger" onClick={() => setR({ ...r, blocks: r.blocks.filter((x) => x.id !== b.id) })} aria-label={t("practice.routines.removeBlock")}><Icon name="close" /></button>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
                {t("practice.routines.blockTitle")}
                <input className="field" value={b.title} maxLength={LIMITS.name} placeholder={t("practice.routines.blockTitlePh")} onChange={(e) => setBlock(b.id, { title: e.target.value })} />
              </label>
              <label className="flex w-28 flex-col gap-1 text-sm" title={t("practice.routines.minutesHint")}>
                {t("practice.routines.minutes")}
                <input className="field" type="number" min={0} max={LIMITS.minutes} step={0.5} value={b.minutes} onChange={(e) => setBlock(b.id, { minutes: Number(e.target.value) || 0 })} />
                <span className="text-meta text-muted">{t("practice.routines.minutesShort")}</span>
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={b.count} onChange={(e) => setBlock(b.id, { count: e.target.checked })} />
              {t("practice.routines.count")} <span className="text-meta text-muted">{t("practice.routines.countHint")}</span>
            </label>
            <details open={Boolean(b.note || b.link)}>
              <summary className="cursor-pointer text-meta text-muted">{t("practice.routines.note")} · {t("practice.routines.link")}</summary>
              <div className="mt-2 flex flex-col gap-2">
                <input className="field" value={b.note} maxLength={LIMITS.note} placeholder={t("practice.routines.notePh")} aria-label={t("practice.routines.note")} onChange={(e) => setBlock(b.id, { note: e.target.value })} />
                <input className="field" value={b.link} maxLength={300} placeholder={t("practice.goals.linkPh")} aria-label={t("practice.routines.link")} onChange={(e) => setBlock(b.id, { link: e.target.value })} />
              </div>
            </details>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-md btn-outline" disabled={r.blocks.length >= LIMITS.blocks} onClick={() => setR({ ...r, blocks: [...r.blocks, blankBlock()] })}>
          + {t("practice.routines.addBlock")}
        </button>
        <button type="submit" className="btn btn-md btn-primary">{t("practice.routines.save")}</button>
        <button type="button" className="btn btn-md btn-ghost" onClick={onDone}>{t("practice.goals.cancel")}</button>
      </div>
      {problem && <p className="text-meta text-danger" role="alert">{problem}</p>}
    </form>
  );
}

/** The starting routines; adding one writes it out in the player's language, ready to change. */
export function Starters({ limit }: { limit?: number }) {
  const t = useT();
  const p = usePractice();
  const [full, setFull] = useState(false);
  const have = new Set(p.doc.routines.map((r) => r.name));
  const list = limit ? STARTERS.slice(0, limit) : STARTERS;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-bold">{t("practice.routines.starters")}</h3>
      <p className="text-meta text-muted">{t("practice.routines.startersBody")}</p>
      <ul className="flex flex-col gap-2">
        {list.map((s) => {
          const name = t(s.name);
          const mins = s.blocks.reduce((a, b) => a + b.minutes, 0);
          return (
            <li key={s.key} className="flex items-start justify-between gap-3 card p-3">
              <div className="min-w-0">
                <p className="font-semibold">{name}{mins ? <span className="font-normal text-muted"> · {t("practice.routines.total", { m: mins })}</span> : null}</p>
                <p className="text-meta text-muted">{t(s.about)}</p>
                <p className="mt-1 text-meta text-muted">{s.blocks.map((b, i) => <Fragment key={i}>{i > 0 && <> <Icon name="arrowRight" /> </>}{t(b.title)}</Fragment>)}</p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-outline shrink-0"
                disabled={have.has(name)}
                onClick={() =>
                  setFull(
                    !saveRoutine({
                      id: newId(),
                      name,
                      blocks: s.blocks.map((b) => ({ id: newId(), title: t(b.title), minutes: b.minutes, note: b.note ? t(b.note) : "", link: b.link ?? "", count: b.count === true })),
                    }),
                  )
                }
              >
                {have.has(name) ? <><Icon name="check" /> {t("practice.goals.have")}</> : <><Icon name="plus" /> {t("practice.routines.addStarter")}</>}
              </button>
            </li>
          );
        })}
      </ul>
      {full && <p className="text-meta text-danger" role="alert">{t("practice.routines.full", { n: LIMITS.routines })}</p>}
    </div>
  );
}

/** Copies a link that carries the routine, for a friend, student or coach. */
function ShareButton({ r }: { r: Routine }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-sm btn-ghost"
      onClick={async () => {
        const url = `${window.location.origin}/practice#r=${encodeRoutine(r)}`;
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        } catch {
          window.prompt(t("practice.share.copyHere"), url);
        }
      }}
    >
      {copied ? <><Icon name="check" /> {t("practice.share.copied")}</> : t("practice.share.button")}
    </button>
  );
}

const subscribeHash = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};
const readShared = () => (window.location.hash.startsWith("#r=") ? window.location.hash.slice(3) : "");

/** A routine someone shared by link: look at it, then add a copy (or don't). */
function SharedRoutine() {
  const t = useT();
  const p = usePractice();
  const code = useSyncExternalStore(subscribeHash, readShared, () => "");
  const [problem, setProblem] = useState("");
  if (!code) return null;
  const r = decodeRoutine(code);
  const close = () => {
    history.replaceState(null, "", "/practice#routines");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  return (
    <section aria-labelledby="shared" className="card flex flex-col gap-2 card-cut p-4">
      <h2 id="shared" className="font-bold">{t("practice.share.title")}</h2>
      {!r ? (
        <p className="text-sm text-danger">{t("practice.share.broken")}</p>
      ) : (
        <>
          <p className="font-semibold">{r.name}</p>
          <ol className="flex flex-col gap-0.5 text-sm text-muted">
            {r.blocks.map((b, i) => (
              <li key={b.id}>
                {i + 1}. {b.title}
                {b.minutes ? ` · ${t("practice.start.mins", { n: b.minutes })}` : ""}
                {b.count ? <> · <Icon name="check" /><Icon name="close" /></> : ""}
                {b.note && <span className="block pl-4 text-meta">{b.note}</span>}
              </li>
            ))}
          </ol>
          <p className="text-meta text-muted">{t("practice.share.note")}</p>
          {problem && <p className="text-meta text-danger" role="alert">{problem}</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {r && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={!p.ready}
            onClick={() => {
              if (!saveRoutine(r)) return setProblem(t("practice.routines.full", { n: LIMITS.routines }));
              close();
            }}
          >
            + {t("practice.share.add")}
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost" onClick={close}>{t("practice.share.no")}</button>
      </div>
    </section>
  );
}

function RoutineCard({ r, onEdit }: { r: Routine; onEdit: () => void }) {
  const t = useT();
  const mins = routineMinutes(r);
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">{r.name}</p>
        <p className="text-meta text-muted">
          {t("practice.routines.blocks", { n: r.blocks.length })}{mins ? ` · ${t("practice.routines.total", { m: Math.round(mins) })}` : ""}
        </p>
      </div>
      <ol className="flex flex-col gap-0.5 text-sm text-muted">
        {r.blocks.map((b, i) => (
          <li key={b.id} className="flex gap-2">
            <span className="w-5 shrink-0 text-right tabular-nums">{i + 1}.</span>
            <span className="min-w-0">
              {b.title}
              {b.minutes ? ` · ${t("practice.start.mins", { n: b.minutes })}` : ""}
              {b.count ? <> · <Icon name="check" /><Icon name="close" /></> : ""}
              {b.link && <> · <PracticeLink href={b.link}>{t("practice.goals.open")}</PracticeLink></>}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Link href={`/practice/session?start=${r.id}`} className="btn btn-sm btn-primary"><Icon name="triangleRight" /> {t("practice.routines.start")}</Link>
        <button type="button" className="btn btn-sm btn-outline" onClick={onEdit}>{t("practice.routines.edit")}</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => saveRoutine({ ...r, id: newId(), name: t("practice.routines.copyName", { name: r.name }).slice(0, LIMITS.name), blocks: r.blocks.map((b) => ({ ...b, id: newId() })) })}>
          {t("practice.routines.copy")}
        </button>
        <ShareButton r={r} />
        <button
          type="button"
          className="btn btn-sm btn-ghost text-danger"
          onClick={() => {
            if (window.confirm(t("practice.routines.deleteAsk", { name: r.name }))) updateDoc((d) => ({ ...d, routines: d.routines.filter((x) => x.id !== r.id) }));
          }}
        >
          {t("practice.routines.delete")}
        </button>
      </div>
    </li>
  );
}

/** The player's week: which routine on which day. Today's shows first on the Today tab. */
function Week() {
  const t = useT();
  const lang = useLang();
  const p = usePractice();
  const dayName = (d: number) => new Intl.DateTimeFormat(lang, { weekday: "long" }).format(new Date(2026, 11, 6 + d)); // 2026-12-06 is a Sunday
  const today = new Date().getDay();
  return (
    <section aria-labelledby="week" className="card flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="week" className="font-bold">{t("practice.week.title")}</h2>
        <ShareWeekButton />
      </div>
      <p className="text-sm text-muted">{t("practice.week.body")}</p>
      <ul className="flex flex-col gap-1.5">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <li key={d} className="flex items-center gap-3">
            <span className={`w-28 shrink-0 text-sm ${d === today ? "font-bold text-brand" : ""}`}>{dayName(d)}</span>
            <select
              className="field min-w-0 flex-1 py-1"
              value={p.doc.week[d]}
              aria-label={dayName(d)}
              onChange={(e) => {
                const id = e.target.value;
                updateDoc((doc) => ({ ...doc, week: doc.week.map((x, i) => (i === d ? id : x)) }));
              }}
            >
              <option value="">{t("practice.week.free")}</option>
              {p.doc.routines.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function RoutinesTab() {
  const t = useT();
  const p = usePractice();
  const [editing, setEditing] = useState<Routine | null>(readRoutineDraft);
  return (
    <div className="flex flex-col gap-4">
      <SharedRoutine />
      <SharedWeekCard />
      <section aria-labelledby="routines" className="card flex flex-col gap-2 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="routines" className="font-bold">{t("practice.routines.title")}</h2>
          {!editing && (
            <button type="button" className="btn btn-sm btn-primary" disabled={p.doc.routines.length >= LIMITS.routines} onClick={() => setEditing({ id: newId(), name: "", blocks: [blankBlock()] })}>
              + {t("practice.routines.new")}
            </button>
          )}
        </div>
        <p className="text-sm text-muted">{t("practice.routines.body")}</p>
        {editing ? (
          <Editor key={editing.id} initial={editing} onDone={() => (keepDraft(DRAFT, null), setEditing(null))} />
        ) : p.doc.routines.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {p.doc.routines.map((r) => <RoutineCard key={r.id} r={r} onEdit={() => setEditing(r)} />)}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t("practice.routines.empty")}</p>
        )}
      </section>
      {p.doc.routines.length > 0 && !editing && <Week />}
      <Guides save={saveRoutine} />
      <section className="card p-4">
        <Starters />
      </section>
    </div>
  );
}
