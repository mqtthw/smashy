"use client";
// Turns Smashy's optional emails on and off (round 1697): a switch on Profile, a button where someone just said they're going.
import { useOptimistic, useTransition } from "react";
import { setEmailReminders } from "@/app/email/actions";
import Hint from "@/components/ui/Hint";
import Icon from "@/components/ui/Icon";
import { runAction, showToast } from "@/components/ui/Toaster";
import { useT } from "@/lib/i18n/client";

export default function EmailSwitch({ on, button = false }: { on: boolean; button?: boolean }) {
  const t = useT();
  const [value, setValue] = useOptimistic(on);
  const [pending, start] = useTransition();
  const set = (next: boolean) =>
    start(async () => {
      setValue(next);
      let to: string | undefined;
      // A failed save says so, and the switch goes back by itself.
      const ok = await runAction(async () => {
        const res = await setEmailReminders(next);
        to = res.to;
        return res;
      });
      if (ok && to) showToast(t("alert.email.on", { to }));
    });
  if (button) {
    return value ? null : (
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => set(true)} disabled={pending} className="btn btn-sm btn-ghost">
          <Icon name="mail" /> {t("alert.email.button")}
        </button>
        <Hint>{t("alert.email.body")}</Hint>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-2">
        <label htmlFor="email-reminders" className="cursor-pointer font-semibold">{t("alert.email.title")}</label>
        <Hint>{t("alert.email.body")}</Hint>
      </span>
      <label className="relative flex shrink-0 cursor-pointer">
        <input id="email-reminders" type="checkbox" role="switch" checked={value} onChange={(e) => set(e.target.checked)} className="peer sr-only" />
        <span aria-hidden="true" className="switch-track" />
      </label>
    </div>
  );
}
