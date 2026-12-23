"use client";

import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/client";
import { useDismiss } from "@/lib/useDismiss";
import { reportLive } from "@/app/play/actions";
import Floating from "./Floating";
import { tryAction } from "./tryAction";

const REASONS = [
  { value: "spam", label: "report.spam" },
  { value: "harassment", label: "report.harassment" },
  { value: "inappropriate", label: "report.inappropriate" },
  { value: "off_topic", label: "report.offTopic" },
  { value: "other", label: "report.other" },
] as const;

/**
 * Small "Report" control for chat messages, lobbies, clips and more. `above`: line the reasons up with the
 * button's left edge (for a button at the left of a menu, like the ⋯ menu on a Reels clip). They open wherever
 * there's room (round 1625).
 */
export default function LiveReportButton({
  kind,
  targetId,
  className = "tap-over text-xs text-muted hover:text-foreground",
  above = false,
}: {
  kind: "chat" | "lobby" | "highlight" | "reel" | "message" | "profile" | "event" | "league" | "vod";
  targetId: string;
  className?: string;
  above?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useDismiss<HTMLSpanElement>(open, () => setOpen(false));
  const [pending, startTransition] = useTransition();
  const t = useT();

  if (done) return <span role="status" className="text-xs text-muted">{t("report.done")}</span>;
  return (
    <span ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} className={className} aria-expanded={open}>
        {t("report.button")}
      </button>
      {open && (
        // Its own text colour: inside a dark menu (Reels) it used to inherit white text on the page's white background.
        <Floating align={above ? "left" : "right"} label={t("report.button")} className="flex w-56 flex-col gap-1 pop-panel p-2 text-xs text-foreground">
          {REASONS.map((r) => (
            <label key={r.value} className="flex min-h-7 items-center gap-2 pointer-coarse:min-h-10">
              <input type="radio" name={`r-${targetId}`} checked={reason === r.value} onChange={() => setReason(r.value)} />
              {t(r.label)}
            </label>
          ))}
          {error && <span role="alert" className="text-danger">{error}</span>}
          <span className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn btn-sm btn-ghost">{t("common.cancel")}</button>
            <button
              type="button"
              disabled={!reason || pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await tryAction(() => reportLive(kind, targetId, reason, ""), t("common.offline"));
                  // A failed report keeps the reasons open, to try again (round 1625).
                  if ("ok" in res && res.ok) setDone(true);
                  else setError(res.error ?? t("report.failed"));
                })
              }
              className="btn btn-sm btn-inverse"
            >
              {t("report.button")}
            </button>
          </span>
        </Floating>
      )}
    </span>
  );
}
