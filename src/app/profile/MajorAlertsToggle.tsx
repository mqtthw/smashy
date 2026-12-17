"use client";

import Hint from "@/components/ui/Hint";
import { useOptimistic, useTransition } from "react";
import { setMajorAlerts } from "./actions";
import { useT } from "@/lib/i18n/client";

/** On/off switch: notify me when a major in my games goes live. */
export default function MajorAlertsToggle({ on }: { on: boolean }) {
  const t = useT();
  const [value, setValue] = useOptimistic(on);
  const [, startTransition] = useTransition();
  return (
    <div className="flex items-center justify-between gap-4">
      {/* Round 1325: what the switch does is behind the "?" (outside the label, so tapping it doesn't flip the switch). */}
      <span className="flex items-center gap-2">
        <label htmlFor="major-alerts" className="cursor-pointer font-semibold">{t("people.majors.title")}</label>
        <Hint>{t("people.majors.body")}</Hint>
      </span>
      {/* The switch itself is its own small label, so the drawn switch still takes the tap. */}
      <label className="relative flex shrink-0 cursor-pointer">
        <input
          id="major-alerts"
          type="checkbox"
          role="switch"
          checked={value}
          onChange={(e) => {
            const next = e.target.checked;
            startTransition(async () => {
              setValue(next);
              await setMajorAlerts(next);
            });
          }}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="relative h-6 w-11 shrink-0 rounded-full bg-line-strong transition-colors peer-checked:bg-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
        />
      </label>
    </div>
  );
}
