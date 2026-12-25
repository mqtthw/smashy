"use client";

import Icon from "@/components/ui/Icon";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { answerOffline } from "@/lib/answerOffline";
import { keepValuesOnSubmit } from "@/lib/forms";
import { setSceneMembership, uploadSceneEmoji } from "@/app/scenes/actions";
import { useT } from "@/lib/i18n/client";
import SignInLink from "@/components/ui/SignInLink";
import { runAction } from "@/components/ui/Toaster";
import { hitSpark } from "@/lib/hitSpark";

/** "Join scene" / "Joined ✓", with the member count. */
export function JoinSceneButton({ sceneId, isMember, count, signedIn }: { sceneId: string; isMember: boolean; count: number; signedIn: boolean }) {
  const t = useT();
  const [pending, start] = useTransition();
  const label = t("media.join.members", { n: count });
  if (!signedIn) {
    return (
      <div className="flex items-center gap-3">
        <SignInLink className="btn btn-md btn-primary">{t("media.join.join")}</SignInLink>
        <span className="text-meta text-muted">{label}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        aria-pressed={isMember}
        aria-busy={pending}
        onClick={(e) => {
          const button = e.currentTarget;
          start(async () => {
            if ((await runAction(() => setSceneMembership(sceneId, !isMember))) && !isMember) hitSpark(button);
          });
        }}
        className={`btn btn-md ${isMember ? "btn-outline" : "btn-primary"}`}
      >
        {t(isMember ? "media.join.joined" : "media.join.join")}{isMember && <> <Icon name="check" /></>}
      </button>
      <span className="text-meta text-muted">{label}</span>
      {isMember && <span className="text-meta text-muted">{t("media.join.canReact")}</span>}
    </div>
  );
}

/** Scene admins: upload a custom emoji (goes to site admins for approval). */
export function EmojiUploadForm({ sceneId }: { sceneId: string }) {
  const t = useT();
  // Round 1659: wrapped, so a sign-in check or a connection that fails comes back as a line to show. Thrown, it replaced
  // the page with the error page, and what was typed here was gone.
  const [state, action, pending] = useActionState<{ error?: string; ok?: boolean }, FormData>(answerOffline(uploadSceneEmoji, () => ({ error: t("common.offline") })), {});
  const form = useRef<HTMLFormElement>(null);
  // Emptied only once it's sent: after an error the name and the picture stay.
  const handled = useRef(state); // once per answer: Back to this page runs effects again
  useEffect(() => {
    if (handled.current === state) return;
    handled.current = state;
    if (state.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} onSubmit={keepValuesOnSubmit(action)} className="flex flex-col gap-2 rounded-xl border border-dashed border-line-strong p-3">
      <input type="hidden" name="scene_id" value={sceneId} />
      <p className="text-meta font-semibold">{t("media.emoji.add")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="emoji-name" className="sr-only">{t("media.emoji.name")}</label>
        <span className="text-muted">:</span>
        <input id="emoji-name" name="name" required pattern="[a-z0-9_]{2,32}" placeholder="satx_hype" className="field w-40 py-1.5" />
        <span className="text-muted">:</span>
        <label htmlFor="emoji-image" className="sr-only">{t("media.emoji.image")}</label>
        <input id="emoji-image" name="image" type="file" required accept="image/png,image/gif,image/webp" className="text-meta" />
        <button disabled={pending} className="btn btn-sm btn-primary">{pending ? t("media.emoji.uploading") : t("media.emoji.submit")}</button>
      </div>
      <p className="text-meta text-muted">
        {t("media.emoji.help")}
      </p>
      {state.error && <p role="alert" className="text-meta text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-meta text-success">{t("media.emoji.submitted")}</p>}
    </form>
  );
}
