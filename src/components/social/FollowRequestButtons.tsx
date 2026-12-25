"use client";

import { useTransition } from "react";
import { acceptFollowRequest, removeFollower } from "@/app/follow-actions";
import { runAction } from "@/components/ui/Toaster";
import { useT } from "@/lib/i18n/client";

/** Accept or decline a follow request. When it doesn't go through, a notice says so and the request stays to try again. */
export default function FollowRequestButtons({ followerId, describedBy }: { followerId: string; describedBy: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const answer = (action: typeof acceptFollowRequest) =>
    startTransition(async () => {
      await runAction(() => action(followerId));
    });
  return (
    <>
      <button type="button" disabled={pending} aria-describedby={describedBy} onClick={() => answer(acceptFollowRequest)} className="btn btn-sm btn-inverse">{t("setroom.notif.accept")}</button>
      <button type="button" disabled={pending} aria-describedby={describedBy} onClick={() => answer(removeFollower)} className="btn btn-sm btn-outline">{t("setroom.notif.decline")}</button>
    </>
  );
}
