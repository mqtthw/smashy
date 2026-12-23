"use client";

import Hint from "@/components/ui/Hint";
import { useOptimistic, useTransition } from "react";
import { setShowStats } from "./actions";
import { runAction } from "@/components/ui/Toaster";
import { useT } from "@/lib/i18n/client";

/** On/off switch: show my start.gg stats (record, characters, rivals) on my profile. */
export default function StatsToggle({ on }: { on: boolean }) {
  const t = useT();
  const [value, setValue] = useOptimistic(on);
  const [, startTransition] = useTransition();
  return (
    <div className="flex items-center justify-between gap-4">
      {/* Round 1325: what the switch does is behind the "?" (outside the label, so tapping it doesn't flip the switch). */}
      <span className="flex items-center gap-2">
        <label htmlFor="show-stats" className="cursor-pointer font-semibold">{t("people.showStats.title")}</label>
        <Hint>{t("people.showStats.body")}</Hint>
      </span>
      {/* The switch itself is its own small label, so the drawn switch still takes the tap. */}
      <label className="relative flex shrink-0 cursor-pointer">
        <input
          id="show-stats"
          type="checkbox"
          role="switch"
          checked={value}
          onChange={(e) => {
            const next = e.target.checked;
            startTransition(async () => {
              setValue(next);
              await runAction(() => setShowStats(next)); // a failed save shows a notice instead of the error page
            });
          }}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="switch-track"
        />
      </label>
    </div>
  );
}
