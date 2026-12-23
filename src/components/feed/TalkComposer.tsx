"use client";

import { useActionState, useState } from "react";
import { answerOffline } from "@/lib/answerOffline";
import { POST_MAX_LENGTH } from "@/lib/postConstants";
import { useT } from "@/lib/i18n/client";

type TalkState = { error?: string; ok?: number; mode?: "comment" | "feed" };

/**
 * "Comment" (stays on this page) or "Post to my feed" (shares the thing with your take).
 * Used on set and clip pages; `hidden` carries which thing it is (e.g. { clip_id }).
 */
export default function TalkComposer({
  action: serverAction,
  hidden,
  placeholder,
  thing,
}: {
  action: (prev: TalkState, fd: FormData) => Promise<TalkState>;
  hidden: Record<string, string>;
  placeholder: string;
  thing: string; // "clip", "set"…
}) {
  const t = useT();
  const [body, setBody] = useState("");
  const [sent, setSent] = useState<"feed" | "comment">("comment"); // which button was pressed: it's the one that says "Posting…"
  const [state, action, pending] = useActionState(async (prev: TalkState, fd: FormData) => {
    const res = await answerOffline(serverAction, () => ({ error: t("common.offline") }))(prev, fd);
    if (res.ok) setBody("");
    return res;
  }, {});
  const remaining = POST_MAX_LENGTH - body.length;

  return (
    <form action={action} className="flex flex-col gap-2">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label htmlFor="talk-body" className="sr-only">{t("feed.talk.label")}</label>
      <textarea
        id="talk-body"
        name="body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        readOnly={pending}
        rows={3}
        placeholder={placeholder}
        className="field resize-y"
      />
      <div className="flex flex-wrap items-center gap-2">
        {remaining <= 100 && <span className={`text-meta tabular-nums ${remaining < 50 ? "text-danger" : "text-muted"}`}>{remaining}</span>}
        <span className="ml-auto flex gap-2">
          <button name="mode" value="feed" onClick={() => setSent("feed")} disabled={pending || !body.trim() || remaining < 0} aria-busy={pending && sent === "feed"} className="btn btn-md btn-outline">{pending && sent === "feed" ? t("share.posting") : t("share.postToFeed")}</button>
          <button name="mode" value="comment" onClick={() => setSent("comment")} disabled={pending || !body.trim() || remaining < 0} aria-busy={pending && sent === "comment"} className="btn btn-md btn-primary">{pending && sent === "comment" ? t("share.posting") : t("feed.talk.comment")}</button>
        </span>
      </div>
      {((!pending && state.error) || remaining < 0) && <p role="alert" className="text-meta text-danger">{remaining < 0 ? t("feed.err.tooLong", { n: POST_MAX_LENGTH }) : state.error}</p>}
      {state.ok && !state.error && (
        <p role="status" className="text-meta text-success">{state.mode === "feed" ? t("feed.talk.posted", { thing }) : t("feed.talk.added")}</p>
      )}
    </form>
  );
}
