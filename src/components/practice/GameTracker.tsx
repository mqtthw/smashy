"use client";
// Games during practice (netplay, friendlies): a tap for each win or loss, and one line about the game while it's
// fresh. Saved with the session; the lines show in the log. Used in the timer and the glance window.
import { useT } from "@/lib/i18n/client";
import { CHARACTERS } from "@/lib/characters";
import { reminderLine } from "@/lib/practice";
import { addGame, answerCue, noteLastGame, setOpponent, undoGame, type Live } from "@/lib/practiceLive";
import { usePractice } from "@/lib/practiceStore";

export default function GameTracker({ live, compact = false }: { live: Live | null; compact?: boolean }) {
  const t = useT();
  const games = live?.games ?? [];
  const wins = games.filter((g) => g.won).length;
  const last = games.at(-1);
  // The cue to check after each game: the first unfinished goal's (the one the daily reminder names too).
  const cue = reminderLine(usePractice().doc);
  const asked = games.filter((g) => typeof g.cue === "boolean");
  return (
    <section className={`card flex flex-col gap-2 ${compact ? "p-3" : "p-4"}`} aria-labelledby="games">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="games" className="text-sm font-bold text-muted">
          {t("practice.games.title")}
          {games.length > 0 && <span className="ml-2 font-mono text-lg text-foreground tabular-nums">{wins}–{games.length - wins}</span>}
        </h2>
        <span className="flex gap-2">
          <button type="button" className="btn btn-sm border border-success/60 text-success" onClick={() => addGame(true, t("practice.runningFree"))}>+ {t("practice.games.won")}</button>
          <button type="button" className="btn btn-sm border border-danger/60 text-danger" onClick={() => addGame(false, t("practice.runningFree"))}>+ {t("practice.games.lost")}</button>
          {games.length > 0 && <button type="button" className="btn btn-sm btn-ghost" onClick={undoGame}>{t("practice.run.undo")}</button>}
        </span>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span className="shrink-0 text-muted">{t("practice.games.vs")}</span>
        <select className="field py-1" value={live?.vs ?? ""} onChange={(e) => setOpponent(e.target.value, t("practice.runningFree"))}>
          <option value="">{t("practice.games.vsAny")}</option>
          {CHARACTERS.melee.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
        </select>
      </label>
      {last && cue && (
        typeof last.cue === "boolean" ? (
          <p className="text-meta text-muted">{t("practice.games.cueTally", { n: asked.filter((g) => g.cue).length, total: asked.length })}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-accent/40 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">{t("practice.games.cueAsk")} <q className="font-semibold">{cue}</q></span>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => answerCue(true, cue)}>{t("practice.games.cueYes")}</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => answerCue(false, cue)}>{t("practice.games.cueNo")}</button>
          </div>
        )
      )}
      {last ? (
        <input
          className="field"
          maxLength={120}
          value={last.note}
          placeholder={t("practice.games.notePh", { n: games.length })}
          aria-label={t("practice.games.notePh", { n: games.length })}
          onChange={(e) => noteLastGame(e.target.value)}
        />
      ) : (
        <p className="text-meta text-muted">{t("practice.games.body")}</p>
      )}
      {!compact && games.length > 1 && (
        <ol className="flex flex-col gap-0.5 text-meta text-muted">
          {games.slice(0, -1).map((g, i) => g.note ? <li key={i}>{i + 1}. {g.won ? "W" : "L"}: {g.note}</li> : null)}
        </ol>
      )}
    </section>
  );
}
