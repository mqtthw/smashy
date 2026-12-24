"use client";
// "Save to your profile" under the replay stats: keeps the summary (not the replays, the connect code or
// opponents' names) and lets the member choose whether it shows on their profile, or remove it.
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { removeReplayStats, saveReplayStats, setReplayStatsShown } from "@/app/replays/actions";
import { useT } from "@/lib/i18n/client";
import type { SavedReplaySummary } from "@/lib/replayProfile";
import { keepReplayStats } from "@/lib/keptReplayStats";

export type SavedState = { games: number; shown: boolean } | null;

export default function SaveReplayPanel({ summary, signedIn, saved: initial, handle, onSaved }: { summary: SavedReplaySummary | null; signedIn: boolean; saved: SavedState; handle: string | null; onSaved?: () => void }) {
  const t = useT();
  const [saved, setSaved] = useState<SavedState>(initial);
  const [show, setShow] = useState(initial?.shown ?? false);
  const [note, setNote] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const [pending, start] = useTransition();

  // A guest who presses any sign-in link keeps their numbers for when they're back (lib/keptReplayStats.ts). On window, as
  // the join window's own listener is (JoinDialog.tsx): it stops the click there, so the link's onClick never runs.
  useEffect(() => {
    if (signedIn || !summary) return;
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('a[href^="/signin"]')) keepReplayStats(summary);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [signedIn, summary]);

  if (!signedIn) {
    return summary ? (
      <p className="text-sm text-muted">
        <Link prefetch={false} href="/signin?next=/replays" className="link">{t("play.replays.save.signIn")}</Link>
      </p>
    ) : null;
  }

  const run = (work: () => Promise<{ ok?: boolean; error?: string }>, done: () => void, okNote: string, undo?: () => void) =>
    start(async () => {
      setNote(null);
      const res: { ok?: boolean; error?: string } = await work().catch(() => ({ error: "save" }));
      setBad(!res.ok);
      if (res.ok) {
        done();
        setNote(okNote);
      } else {
        undo?.();
        setNote(t("play.replays.save.err"));
      }
    });

  return (
    <section aria-labelledby="save-replays" className="card flex flex-col gap-3 p-4">
      <h2 id="save-replays" className="font-bold">{t("play.replays.save.title")}</h2>
      {saved && (
        <p className="text-sm">
          {t("play.replays.save.current", { n: saved.games })}{" "}
          <span className="text-muted">{saved.shown ? t("play.replays.save.shownNow") : t("play.replays.save.hiddenNow")}</span>
          {handle && (
            <>
              {" "}
              <Link href={`/u/${handle}?tab=stats`} className="link">{t("play.replays.save.view")}</Link>
            </>
          )}
        </p>
      )}
      <p className="text-meta text-muted">{t("play.replays.save.help")}</p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={show}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            setShow(next);
            if (saved) run(() => setReplayStatsShown(next), () => setSaved({ ...saved, shown: next }), t("play.replays.save.saved"), () => setShow(!next)); // a switch that didn't save goes back (round 1625)
          }}
        />
        <span>{t("play.replays.save.show")}</span>
      </label>
      <div className="flex flex-wrap gap-2">
        {summary && (
          <button
            type="button"
            disabled={pending}
            className="btn btn-md btn-primary"
            onClick={() => run(() => saveReplayStats(summary, show), () => (setSaved({ games: summary.games, shown: show }), onSaved?.()), t("play.replays.save.saved"))}
          >
            {saved ? t("play.replays.save.update") : t("play.replays.save.button")}
          </button>
        )}
        {saved && (
          <button type="button" disabled={pending} className="btn btn-md btn-outline" onClick={() => window.confirm(t("play.replays.save.removeAsk")) && run(removeReplayStats, () => setSaved(null), t("play.replays.save.removed"))}>
            {t("play.replays.save.remove")}
          </button>
        )}
      </div>
      {note && <p role={bad ? "alert" : "status"} className={`text-sm ${bad ? "text-danger" : ""}`}>{note}</p>}
    </section>
  );
}
