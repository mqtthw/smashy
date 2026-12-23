"use client";
// A week's plan as a link (lib/practiceWeek.ts): the button that copies it, and the card whoever opens it sees
// before making it theirs.
import Icon from "@/components/ui/Icon";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLang, useT } from "@/lib/i18n/client";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import { decodeWeek, encodeWeek, takeWeek as applyWeek, weekAdds, weekToShare, type SharedWeek } from "@/lib/practiceWeek";
import { routineMinutes } from "./shared";

/** Copies a link that carries this week's routines, days and focus. Hidden until a day has a routine. */
export function ShareWeekButton() {
  const t = useT();
  const p = usePractice();
  const [copied, setCopied] = useState(false);
  const week = weekToShare(p.doc);
  if (!week) return null;
  return (
    <button
      type="button"
      className="btn btn-sm btn-ghost"
      onClick={async () => {
        const code = await encodeWeek(week);
        if (!code) return;
        const url = `${window.location.origin}/practice#w=${code}`;
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        } catch {
          window.prompt(t("practice.share.copyHere"), url);
        }
      }}
    >
      {copied ? <><Icon name="check" /> {t("practice.share.copied")}</> : <><Icon name="share" /> {t("practice.weekshare.button")}</>}
    </button>
  );
}

const subscribeHash = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};
const readShared = () => (window.location.hash.startsWith("#w=") ? window.location.hash.slice(3) : "");

/** A week someone shared by link: look at it, then use it (or don't). */
export function SharedWeekCard() {
  const t = useT();
  const lang = useLang();
  const p = usePractice();
  const code = useSyncExternalStore(subscribeHash, readShared, () => "");
  const [got, setGot] = useState<{ code: string; week: SharedWeek | null } | null>(null);
  const [state, setState] = useState<"" | "full" | "used">("");
  useEffect(() => {
    if (!code) return;
    let live = true;
    void decodeWeek(code).then((week) => live && setGot({ code, week }));
    return () => {
      live = false;
    };
  }, [code]);
  if (state === "used") return <p className="card p-3 text-sm font-semibold" role="status"><Icon name="check" /> {t("practice.weekshare.used")}</p>;
  if (!code || got?.code !== code) return null;
  const w = got.week;
  const close = () => {
    history.replaceState(null, "", "/practice#routines");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  const dayName = (d: number) => new Intl.DateTimeFormat(lang, { weekday: "long" }).format(new Date(2026, 11, 6 + d)); // 2026-12-06 is a Sunday
  return (
    <section aria-labelledby="sharedweek" className="card flex flex-col gap-2 card-cut p-4">
      <h2 id="sharedweek" className="font-bold">{t("practice.weekshare.title")}</h2>
      {!w ? (
        <p className="text-sm text-danger">{t("practice.share.broken")}</p>
      ) : (
        <>
          {w.focus && (
            <p className="font-semibold">
              {t("practice.after.routine", { what: w.focus.text })}
              {w.focus.cue && <span className="block text-sm font-normal text-brand"><Icon name="chevronRight" /> {w.focus.cue}</span>}
            </p>
          )}
          <ul className="flex flex-col gap-0.5 text-sm">
            {[1, 2, 3, 4, 5, 6, 0].filter((d) => w.week[d] >= 0).map((d) => {
              const r = w.routines[w.week[d]];
              const mins = routineMinutes(r);
              return (
                <li key={d} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="w-28 shrink-0 text-muted">{dayName(d)}</span>
                  <span className="min-w-0 break-words font-semibold">{r.name}</span>
                  {mins > 0 && <span className="text-meta text-muted">{t("practice.start.mins", { n: Math.round(mins) })}</span>}
                </li>
              );
            })}
          </ul>
          {w.routines.map((r) => (
            <details key={r.id} className="text-sm">
              <summary className="cursor-pointer text-muted">{r.name}</summary>
              <ol className="flex flex-col gap-0.5 pl-4 text-muted">
                {r.blocks.map((b, i) => (
                  <li key={b.id}>
                    {i + 1}. {b.title}
                    {b.minutes ? ` · ${t("practice.start.mins", { n: b.minutes })}` : ""}
                    {b.note && <span className="block pl-4 text-meta">{b.note}</span>}
                  </li>
                ))}
              </ol>
            </details>
          ))}
          <p className="text-meta text-muted">{t("practice.weekshare.note")}</p>
          {state === "full" && <p className="text-meta text-danger" role="alert">{t("practice.weekshare.full", { n: weekAdds(p.doc, w) })}</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {w && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={!p.ready}
            onClick={() => {
              let ok = false;
              updateDoc((d) => {
                const next = applyWeek(d, w);
                ok = next !== null;
                return next ?? d;
              });
              if (!ok) return setState("full");
              setState("used");
              close();
            }}
          >
            {t("practice.weekshare.use")}
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost" onClick={close}>{t("practice.share.no")}</button>
      </div>
    </section>
  );
}
