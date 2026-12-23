"use client";
// The sample plan (lib/practiceSample.ts): a card that shows a filled-in board, routines and week for a character, and
// makes them the player's own if they want. Opened by /practice#sample=fox (or marth, falco, another character in SAMPLES).
import Icon from "@/components/ui/Icon";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLang, useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import { boardPicture, stickerPictures } from "@/lib/practiceBoardImage";
import { boardInUse, isSample, samplePlan, SAMPLES, takeSample, type SampleKey } from "@/lib/practiceSample";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import { AREAS } from "@/lib/practiceTree";
import { routineMinutes } from "./shared";

const HASH = "#sample=";
const subscribeHash = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};
const readOn = (): SampleKey | "" => {
  const h = window.location.hash;
  const key = h.startsWith(HASH) ? h.slice(HASH.length) : "";
  return isSample(key) ? key : "";
};
const NAME: Record<SampleKey, MessageKey> = { fox: "practice.sample.name.fox", marth: "practice.sample.name.marth", falco: "practice.sample.name.falco", sheik: "practice.sample.name.sheik", "captain-falcon": "practice.sample.name.falcon", peach: "practice.sample.name.peach", jigglypuff: "practice.sample.name.puff", "ice-climbers": "practice.sample.name.ics", pikachu: "practice.sample.name.pikachu", luigi: "practice.sample.name.luigi", samus: "practice.sample.name.samus", yoshi: "practice.sample.name.yoshi", ganondorf: "practice.sample.name.ganon", "dr-mario": "practice.sample.name.doc", "donkey-kong": "practice.sample.name.dk", mewtwo: "practice.sample.name.mewtwo", mario: "practice.sample.name.mario" };

/** The way in: a line of plain links, one per sample, that open the card. */
export function SampleLink({ className = "link text-meta" }: { className?: string }) {
  const t = useT();
  return (
    <span className={className.includes("text-meta") ? "text-meta" : undefined}>
      {t("practice.sample.link")}{" "}
      {SAMPLES.map((key, i) => (
        <span key={key}>
          {i > 0 && " · "}
          <a
            href={`${HASH}${key}`}
            className={className}
            onClick={(e) => {
              e.preventDefault();
              history.replaceState(null, "", `/practice${HASH}${key}`);
              window.dispatchEvent(new HashChangeEvent("hashchange"));
              window.scrollTo({ top: 0 });
            }}
          >
            {t(NAME[key])}
          </a>
        </span>
      ))}
    </span>
  );
}

export function SampleCard() {
  const t = useT();
  const lang = useLang();
  const p = usePractice();
  const on = useSyncExternalStore(subscribeHash, readOn, (): SampleKey | "" => "");
  // The picture belongs to one plan: another sample's card never shows the last one's board while its own is drawn.
  const [drawn, setDrawn] = useState<{ plan: object; url: string } | null>(null);
  const [state, setState] = useState<"" | "sure" | "full" | "used" | "usedKept">("");
  // Made once each time the card opens (fresh ids), in the player's language.
  const plan = useMemo(
    () =>
      on
        ? samplePlan(on, lang, {
            title: t("practice.sample.boardTitle", { name: t(NAME[on]) }),
            credit: (by, title) => t("practice.sample.credit", { by, title }),
            drills: (by) => t("practice.sample.drills", { by }),
            movement: t("practice.tree.area.movement"),
            areas: AREAS.map((a) => t(a)),
            ledge: t("practice.tree.area.ledge"),
          })
        : null,
    [on, lang, t],
  );
  useEffect(() => {
    if (!plan) return;
    let live = true;
    void stickerPictures(plan.board).then((icons) => {
      if (!live) return;
      try {
        const url = boardPicture(plan.board, [plan.goal], { stage: (key) => t(`practice.board.stage.${key}` as MessageKey), goal: t("practice.board.goal") }, icons).toDataURL("image/png");
        setDrawn({ plan, url });
      } catch {
        /* no preview */
      }
    });
    return () => {
      live = false;
    };
  }, [plan, t]);

  if (!on && (state === "used" || state === "usedKept")) return <p className="card p-3 text-sm font-semibold" role="status"><Icon name="check" /> {t(state === "used" ? "practice.sample.used" : "practice.sample.usedKept")}</p>;
  if (!on || !plan || !p.ready) return null;
  const close = () => {
    history.replaceState(null, "", "/practice");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  const use = (replace: boolean) => {
    let ok = false;
    const kept = boardInUse(p.doc) && !replace;
    updateDoc((d) => {
      const next = takeSample(d, plan, replace);
      ok = next !== null;
      return next ?? d;
    });
    if (!ok) return setState("full");
    setState(kept ? "usedKept" : "used");
    // The thanks stays long enough to read, then gets out of the way.
    setTimeout(() => setState(""), 9000);
    close();
  };
  const mine = boardInUse(p.doc);
  const picture = drawn?.plan === plan ? drawn.url : "";
  const dayName = (d: number) => new Intl.DateTimeFormat(lang, { weekday: "long" }).format(new Date(2026, 11, 6 + d)); // 2026-12-06 is a Sunday
  const routine = (id: string) => plan.routines.find((r) => r.id === id);
  return (
    <section aria-labelledby="sample" className="card flex flex-col gap-3 card-cut p-4">
      <div>
        <h2 id="sample" className="font-bold">{t("practice.sample.title", { name: t(NAME[on]) })}</h2>
        <p className="text-sm text-muted">{t("practice.sample.body", { names: plan.credits.join(", ") })}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture drawn in this browser, not a file */}
      {picture && <img src={picture} alt={t("practice.sample.alt")} className="max-h-96 w-full card object-contain" style={{ background: "#22302a" }} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="text-sm font-bold">{t("practice.sample.routines")}</h3>
          <ul className="flex flex-col gap-0.5 text-sm">
            {plan.routines.map((r) => (
              <li key={r.id}>
                <details>
                  <summary className="cursor-pointer">
                    {r.name} <span className="text-meta text-muted">{t("practice.start.mins", { n: Math.round(routineMinutes(r)) })}</span>
                  </summary>
                  <ol className="flex flex-col gap-0.5 pl-4 text-meta text-muted">
                    {r.blocks.map((b, i) => (
                      <li key={b.id}>
                        {i + 1}. {b.title}
                        {b.minutes ? ` · ${t("practice.start.mins", { n: b.minutes })}` : ""}
                      </li>
                    ))}
                  </ol>
                </details>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-bold">{t("practice.sample.week")}</h3>
          <ul className="flex flex-col gap-0.5 text-sm">
            {[1, 2, 3, 4, 5, 6, 0].filter((d) => plan.week[d]).map((d) => (
              <li key={d} className="flex gap-2">
                <span className="w-24 shrink-0 text-muted">{dayName(d)}</span>
                <span className="min-w-0 break-words">{routine(plan.week[d])?.name}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {state === "full" && <p className="text-meta text-danger" role="alert">{t("practice.sample.full")}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm btn-primary" onClick={() => use(false)}>{t(mine ? "practice.sample.keep" : "practice.sample.use")}</button>
        {mine &&
          (state === "sure" ? (
            <button type="button" className="btn btn-sm btn-outline text-danger" onClick={() => use(true)}>{t("practice.sample.replaceSure")}</button>
          ) : (
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setState("sure")}>{t("practice.sample.replace")}</button>
          ))}
        <button type="button" className="btn btn-sm btn-ghost" onClick={close}>{t("practice.share.no")}</button>
      </div>
    </section>
  );
}
