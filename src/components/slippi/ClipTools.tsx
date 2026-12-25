"use client";
// A saved replay clip's owner tools (round 1043): post it to the feed with your own words, rename it, delete it.
// Used on the clip's page and in the replay player right after saving a clip.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteReplayClip, postReplayClip, renameReplayClip } from "@/app/replays/clip-actions";
import { showToast } from "@/components/ui/Toaster";
import { tryAction } from "@/lib/actionTry";
import { useT } from "@/lib/i18n/client";
import { POST_MAX_LENGTH } from "@/lib/postConstants";

/** "Post to the feed": a caption (the clip's title if left empty), a spoiler switch, and Post. */
export function PostClipForm({ id, title, onPosted }: { id: string; title: string; onPosted?: (postId: string | null) => void }) {
  const t = useT();
  const [body, setBody] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posted, setPosted] = useState<string | null | undefined>(undefined);
  const [pending, start] = useTransition();
  if (posted !== undefined) {
    return (
      <p className="text-sm font-semibold text-success" role="status">
        <Icon name="check" /> {t("play.clip.posted")} {posted && <Link href={`/post/${posted}`} className="text-brand underline">{t("play.clip.seePost")}</Link>}
      </p>
    );
  }
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          let postId: string | null = null;
          const failed = await tryAction(async () => {
            const res = await postReplayClip(id, body, spoiler);
            postId = res.postId ?? null;
            return res;
          }, t("common.offline"));
          if (failed) setError(failed);
          else {
            setPosted(postId);
            onPosted?.(postId);
          }
        });
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="text-meta font-semibold">{t("play.clip.caption")}</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={POST_MAX_LENGTH} rows={2} placeholder={title} className="field min-h-16 resize-y" />
      </label>
      <label className="flex items-center gap-2 text-meta">
        <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} />
        {t("play.clip.spoiler")}
      </label>
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className="btn btn-md btn-primary">{pending ? t("play.clip.posting") : t("play.clip.post")}</button>
        {error && <span className="text-meta text-danger" role="alert">{error}</span>}
      </div>
    </form>
  );
}

/** The clip page's owner tools: rename, post (when it isn't on a post yet), delete. */
export default function ClipTools({ id, title, postId }: { id: string; title: string; postId: string | null }) {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState(title);
  const [pending, start] = useTransition();
  return (
    <div className="card flex flex-col gap-3 p-4">
      <h2 className="text-meta font-semibold uppercase tracking-wide text-muted">{t("play.clip.yours")}</h2>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const failed = await tryAction(() => renameReplayClip(id, name), t("common.offline"));
            showToast(failed ?? t("play.clip.renamed"));
            if (!failed) router.refresh();
          });
        }}
      >
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-meta font-semibold">{t("play.clip.title")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="field" />
        </label>
        <button type="submit" disabled={pending || !name.trim() || name.trim() === title} className="btn btn-md btn-outline">{t("play.clip.rename")}</button>
      </form>
      {!postId && <PostClipForm id={id} title={title} onPosted={() => router.refresh()} />}
      <button
        type="button"
        disabled={pending}
        className="self-start text-meta font-semibold text-danger"
        onClick={() => {
          if (!window.confirm(t("play.clip.deleteConfirm"))) return;
          start(async () => {
            const failed = await tryAction(() => deleteReplayClip(id), t("common.offline"));
            if (failed) showToast(failed);
            else router.push("/replays/clips");
          });
        }}
      >
        {t("play.clip.delete")}
      </button>
    </div>
  );
}
