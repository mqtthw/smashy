"use client";
// "Graphics: Plain / Detailed" (round 1164, Matthew: "Make it easy to toggle on the detailed stage and characters"):
// one switch for both looks, next to every picture that has them (the trainers, the replay quizzes, the replay and
// clip players). Plain, every stage is its shape and every fighter its outline (rounds 1150 and 1154: light on a slow
// phone or computer, and nothing to download); Detailed, both as the game draws them (lib/stageDraw.ts,
// lib/outlines.ts). It replaced two small separate switches ("Stage details", "Fighter details") that only some
// games showed. Saved for this browser; a browser that had only one of the two on shows neither side lit until picked.
// Round 1165 (Matthew: "the switch is kind of hard to notice"): a gold-edged bar with bigger sides, and until this
// browser has picked a side it glows, with a line saying what Detailed shows.
import { useEffect } from "react";
import { useT } from "@/lib/i18n/client";
import { FIGHTER_DETAIL_KEY, setFighterDetail } from "@/lib/outlines";
import { STAGE_DETAIL_KEY, setStageDetail } from "@/lib/stageDraw";
import { useStoredState } from "@/lib/useStoredState";

export default function DetailSwitch({ disabled = false, className = "" }: { disabled?: boolean; className?: string }) {
  const t = useT();
  const [stage, setStage] = useStoredState(STAGE_DETAIL_KEY, "");
  const [fighter, setFighter] = useStoredState(FIGHTER_DETAIL_KEY, "");
  const fresh = stage === "" && fighter === ""; // never picked here
  useEffect(() => setStageDetail(stage === "1"), [stage]);
  useEffect(() => setFighterDetail(fighter === "1"), [fighter]);
  const pick = (on: boolean) => {
    setStage(on ? "1" : "0");
    setFighter(on ? "1" : "0");
  };
  return (
    <div className={`detail-bar self-start ${fresh ? "detail-new" : ""} ${className}`} title={t("play.watch.graphicsHow")}>
      <span className="detail-label">
        <span aria-hidden="true">✦ </span>
        {t("play.watch.graphics")}
      </span>
      <div className="arcade-seg detail-seg" role="group" aria-label={t("play.watch.graphics")}>
        <button type="button" disabled={disabled} aria-pressed={stage !== "1" && fighter !== "1"} onClick={() => pick(false)}>
          {t("play.watch.graphicsPlain")}
        </button>
        <button type="button" disabled={disabled} aria-pressed={stage === "1" && fighter === "1"} onClick={() => pick(true)}>
          {t("play.watch.graphicsFull")}
        </button>
      </div>
      {fresh && <span className="detail-try">{t("play.watch.graphicsTry")}</span>}
    </div>
  );
}
