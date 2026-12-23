"use client";

import { useState, useTransition } from "react";
import { tryAction } from "@/lib/actionTry";
import { useT } from "@/lib/i18n/client";
import { acceptRequest, blockUser, leaveConversation } from "../actions";

/** Accept, delete or block, on a message request. One tap is enough, and a failure says so (round 1625: it looked like nothing happened). */
export default function RequestButtons({ conversationId, name, otherId }: { conversationId: string; name: string; otherId: string | null }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ error?: string } | void>) => startTransition(async () => setError(await tryAction(fn, t("play.msg.loadError"))));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => run(() => acceptRequest(conversationId))} className="btn btn-sm btn-primary">{t("play.msg.accept")}</button>
        <button type="button" disabled={pending} onClick={() => window.confirm(t("play.msg.deleteConfirm")) && run(() => leaveConversation(conversationId))} className="btn btn-sm btn-outline">{t("play.msg.delete")}</button>
        {otherId && (
          <button type="button" disabled={pending} onClick={() => window.confirm(t("play.msg.blockConfirm", { name })) && run(() => blockUser(otherId, conversationId))} className="btn btn-sm btn-danger">{t("play.msg.block")}</button>
        )}
      </div>
      {error && <p role="alert" className="text-danger">{error}</p>}
    </>
  );
}
