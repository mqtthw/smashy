"use client";

import { useState, useTransition } from "react";
import { blockUser, muteUser, startDirect, unblockUser } from "@/app/messages/actions";
import { reportLive } from "@/app/play/actions";
import { useDismiss } from "@/lib/useDismiss";
import Icon from "@/components/ui/Icon";
import { showToast } from "@/components/ui/Toaster";
import { tryAction } from "@/lib/actionTry";
import { useT } from "@/lib/i18n/client";

const REPORT_REASONS = [
  { value: "inappropriate", label: "play.msg.reason.inappropriate" },
  { value: "harassment", label: "play.msg.reason.harassment" },
  { value: "spam", label: "play.msg.reason.spam" },
] as const;

/** On someone's profile: Message, and a menu with Mute, Report and Block. */
export default function ProfileMessageActions({
  profileId,
  tag,
  canMessage,
  blocked,
  muted,
}: {
  profileId: string;
  tag: string;
  canMessage: boolean;
  blocked: boolean;
  muted: boolean;
}) {
  const t = useT();
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // On a phone these buttons start at the left edge, so what they open goes right from there (round 1625: it used to
  // hang off the left of the screen). Where the header fits on one row, they sit at the right edge.
  const under = "absolute left-0 top-full z-20 mt-1 sm:left-auto sm:right-0";
  const box = useDismiss<HTMLDivElement>(menu, () => setMenu(false));

  const run = (fn: () => Promise<{ error?: string } | void>) =>
    startTransition(async () => {
      setError(null);
      setError(await tryAction(fn, t("play.msg.loadError")));
      setMenu(false);
    });

  return (
    <div ref={box} className="relative flex shrink-0 items-center gap-2">
      {canMessage && !blocked && (
        <button type="button" disabled={pending} onClick={() => run(() => startDirect(profileId))} className="btn btn-md btn-outline" aria-label={t("play.msg.messageName", { name: tag })}>
          <Icon name="mail" /> {t("play.msg.message")}
        </button>
      )}
      <button type="button" onClick={() => { setMenu(!menu); setError(null); }} aria-expanded={menu} aria-label={t("play.msg.moreOptions")} className="btn btn-md btn-ghost px-2.5">
        <Icon name="more" />
      </button>
      {menu && (
        <div className={`menu-pop ${under} w-64 pop-panel p-1 text-sm`}>
          {!blocked && (
            <button type="button" disabled={pending} onClick={() => run(() => muteUser(profileId, !muted))} className="w-full rounded-[3px] px-3 py-2 text-left hover:bg-surface">
              {muted ? t("play.msg.unmuteName", { name: tag }) : t("play.msg.muteName", { name: tag })}
              <span className="block text-meta text-muted">{muted ? t("play.msg.unmuteNote") : t("play.msg.muteNote")}</span>
            </button>
          )}
          {REPORT_REASONS.map((r) => (
            <button
              key={r.value}
              type="button"
              disabled={pending}
              onClick={() =>
                window.confirm(t("play.msg.reportConfirm", { name: tag, reason: t(r.label) })) &&
                run(async () => {
                  const res = await reportLive("profile", profileId, r.value, "");
                  if (res.ok) showToast(t("report.done"));
                  return res;
                })
              }
              className="w-full rounded-[3px] px-3 py-2 text-left text-meta pointer-coarse:min-h-10 hover:bg-surface"
            >
              {t("play.msg.reportProfile", { reason: t(r.label) })}
            </button>
          ))}
          {blocked ? (
            <button type="button" disabled={pending} onClick={() => run(() => unblockUser(profileId))} className="w-full rounded-[3px] px-3 py-2 text-left hover:bg-surface">
              {t("play.msg.unblockName", { name: tag })}
            </button>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() => window.confirm(t("play.msg.blockConfirm", { name: tag })) && run(() => blockUser(profileId))}
              className="w-full rounded-[3px] px-3 py-2 text-left text-danger hover:bg-surface"
            >
              {t("play.msg.blockName", { name: tag })}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className={`${under} w-56 pop-panel p-2 text-meta text-danger`}>{error}</p>}
    </div>
  );
}
