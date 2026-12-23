"use client";

import Icon from "@/components/ui/Icon";
import { useRef, useState, useTransition } from "react";
import { clearPicks, savePicks } from "@/app/pickem/actions";
import Hint from "@/components/ui/Hint";
import { hitSpark } from "@/lib/hitSpark";
import type { Seed } from "@/lib/pickem";
import { samePicks, usablePicks } from "@/lib/pickemForm";
import { useT } from "@/lib/i18n/client";

/**
 * Make or change your picks: tap players to put them in your top 8 (up to 8), and mark one of them
 * as your champion. Saved on the server; changeable until the event starts. Round 1625: the count, "Save"
 * and what went wrong stay at the bottom of the screen, in reach of all 32 names.
 */
export default function PickForm({ eventId, seeds, saved }: { eventId: string; seeds: Seed[]; saved: { champion: string; top8: string[] } | null }) {
  const t = useT();
  const kept = usablePicks(saved, new Set(seeds.map((s) => s.playerId)));
  const [top8, setTop8] = useState<string[]>(kept.top8);
  const [champion, setChampion] = useState<string | null>(kept.champion);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [starred, setStarred] = useState<string | null>(null); // the star just tapped, for its small pop
  const saveButton = useRef<HTMLButtonElement>(null);
  const tagOf = new Map(seeds.map((s) => [s.playerId, s.tag]));
  const unsaved = !samePicks({ champion, top8 }, kept);
  const canSave = !!champion && !pending;
  const toggle = (id: string) => {
    if (pending) return;
    setNote(null);
    setError(null);
    if (top8.includes(id)) {
      setTop8(top8.filter((x) => x !== id));
      if (champion === id) setChampion(null);
    } else if (top8.length < 8) {
      setTop8([...top8, id]);
      if (!champion) setChampion(id);
    } else setError(t("play.pickem.full"));
  };
  const crown = (id: string) => {
    if (pending) return;
    setNote(null);
    setError(null);
    setChampion(id);
    setStarred(id);
  };
  const run = (fn: () => Promise<{ error?: string }>, done: () => void) =>
    start(async () => {
      setError(null);
      setNote(null);
      try {
        const res = await fn();
        if (res.error) setError(res.error);
        else done();
      } catch {
        setError(t("common.offline"));
      }
    });
  const save = () => {
    if (!champion || pending) return;
    run(() => savePicks(eventId, champion, top8), () => {
      setNote(t("play.pickem.saved"));
      hitSpark(saveButton.current);
    });
  };
  const clear = () => {
    if (pending || !window.confirm(t("play.pickem.clearConfirm"))) return;
    run(() => clearPicks(eventId), () => {
      // The names go too: they used to stay ticked under "Cleared."
      setTop8([]);
      setChampion(null);
      setNote(t("play.pickem.cleared"));
      saveButton.current?.focus({ preventScroll: true }); // this button is about to go
    });
  };
  const hint = !top8.length ? null : !champion ? t("play.pickem.needChampion") : unsaved ? t("play.pickem.unsaved") : null;

  return (
    <section className="card flex flex-col gap-3 p-4" aria-labelledby="your-picks">
      <div className="flex items-center gap-2">
        <h2 id="your-picks" className="font-bold">{saved ? t("play.pickem.yourPicks") : t("play.pickem.makePicks")}</h2>
        <Hint>{t("play.pickem.howTo")}</Hint>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {top8.length ? (
          top8.map((id) => (
            <span key={id} className="badge max-w-full border border-line py-0 pl-0">
              <button
                type="button"
                onClick={() => crown(id)}
                aria-label={t("play.pickem.makeChampion", { name: tagOf.get(id) ?? "" })}
                aria-pressed={champion === id}
                className={`inline-flex size-8 shrink-0 items-center justify-center text-lg leading-none ${champion === id ? "text-brand" : "text-muted"}`}
              >
                {/* A filled star or an empty one: the color isn't the only sign. */}
                <span className={champion === id && starred === id ? "hit-pop" : ""}><Icon name="star" filled={champion === id} /></span>
              </button>
              <span className="truncate">{tagOf.get(id)}</span>
            </span>
          ))
        ) : (
          <span className="text-muted">{t("play.pickem.nobodyPicked")}</span>
        )}
      </div>
      {champion && (
        <p className="text-sm">
          {t("play.pickem.champion")} <b>{tagOf.get(champion)}</b>
        </p>
      )}
      <ol className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        {seeds.map((s) => {
          const on = top8.includes(s.playerId);
          return (
            <li key={s.playerId}>
              <button
                type="button"
                onClick={() => toggle(s.playerId)}
                aria-pressed={on}
                className="pick-side pick-row scroll-mb-48"
              >
                <span className="w-6 shrink-0 text-right text-meta tabular-nums text-muted">{s.seed}</span>
                {/* On a narrow phone the sponsor is what's cut short, not the player. */}
                <span className="flex min-w-0 flex-1 gap-1">
                  {s.prefix && <span className="min-w-0 shrink-[99] truncate text-muted">{s.prefix} |</span>}
                  <b className="min-w-0 truncate">{s.tag}</b>
                </span>
                {on && <span className="shrink-0 text-meta font-semibold">{champion === s.playerId ? <><Icon name="star" filled /> {t("play.pickem.championTag")}</> : t("play.pickem.in")}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {/* Above the phone's menu bar, and at the bottom of the window on a computer. */}
      <div className="sticky bottom-[calc(var(--dock-h,4.5rem)+var(--dock-gap,0.5rem))] z-[5] -mx-4 -mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line glass-sticky px-4 py-2 md:bottom-0">
        <p role="status" className="w-full text-sm">
          <span className="text-muted">{t("play.pickem.top8Count", { n: top8.length })}</span>
          {!error && (note ?? hint) && <span className={note ? "text-success" : ""}> · {note ?? hint}</span>}
        </p>
        {error && <p role="alert" className="w-full text-sm text-danger">{error}</p>}
        <button ref={saveButton} type="button" aria-disabled={!canSave} onClick={save} className="btn btn-md btn-primary">
          {pending ? t("common.saving") : saved ? t("play.pickem.saveChanges") : t("play.pickem.save")}
        </button>
        {saved && (
          <button type="button" aria-disabled={pending} onClick={clear} className="min-h-10 text-sm text-muted underline">
            {t("play.pickem.clear")}
          </button>
        )}
      </div>
    </section>
  );
}
