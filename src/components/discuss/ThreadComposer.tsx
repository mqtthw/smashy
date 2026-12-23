"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { createPost, type ComposeState } from "@/app/feed-actions";
import GameOptions from "@/components/GameOptions";
import { AddPhotoButton, DraftImages, imagesField, MAX_IMAGES, useAddImages, type DraftImage } from "@/components/feed/ImagePicker";
import { CHARACTERS } from "@/lib/characters";
import { answerOffline } from "@/lib/answerOffline";
import { showToast } from "@/components/ui/Toaster";
import { keepValuesOnSubmit } from "@/lib/forms";
import { FLAIRS, THREAD_MAX_LENGTH, THREAD_TITLE_MAX, type FeedGame, type Flair } from "@/lib/postConstants";
import { flairKey } from "@/components/feed/flairKey";
import { useT } from "@/lib/i18n/client";

const DRAFT_KEY = "smashy-draft:thread";

/** Start a discussion: a title, a flair, a game (and character/matchup), and a longer post. */
export default function ThreadComposer({ defaultGame = "general", defaultCharacter = "", defaultVs = "", defaultFlair = "discussion" }: { defaultGame?: FeedGame; defaultCharacter?: string; defaultVs?: string; defaultFlair?: Flair }) {
  const t = useT();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [flair, setFlair] = useState<Flair>(defaultFlair);
  const [game, setGame] = useState<FeedGame>(defaultGame);
  const [character, setCharacter] = useState(defaultCharacter);
  const [vs, setVs] = useState(defaultVs);
  const [spoiler, setSpoiler] = useState(false);
  const [images, setImages] = useState<DraftImage[]>([]);
  const addImages = useAddImages(images, setImages);
  const uploading = images.some((i) => i.status === "uploading");
  const [state, action, pending] = useActionState<ComposeState, FormData>(answerOffline(createPost, () => ({ error: t("common.offline") })), {});
  // Pressing "Post thread" says what's missing (the browser points at an empty title or post) instead of a dead button.
  const [tried, setTried] = useState(false);
  const failedPhoto = images.some((i) => i.status === "error");
  const remaining = THREAD_MAX_LENGTH - body.length;
  const message = remaining < 0 ? t("feed.err.tooLong", { n: THREAD_MAX_LENGTH }) : tried && failedPhoto ? t("feed.compose.mediaFailed") : !pending && !state.postId && state.error; // with a postId it's up, and said on its page

  // Keep the draft in this browser so a refresh doesn't lose a long post.
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "null") as { title?: string; body?: string } | null;
      if (saved) void Promise.resolve().then(() => {
        setTitle((t) => t || saved.title || "");
        setBody((b) => b || saved.body || "");
      });
    } catch {}
  }, []);
  useEffect(() => {
    try {
      if (title.trim() || body.trim()) window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, body }));
      else window.localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }, [title, body]);

  // Once per posted thread (round 809). The app keeps this page as it was when you leave it, so on
  // coming back to "New thread" the posted thread's id was still here and this sent you to that thread
  // again instead of showing the form (Matthew, 2026-11-24). The form is also emptied for the next one.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!state.postId || opened.current === state.postId) return;
    opened.current = state.postId;
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {}
    void Promise.resolve().then(() => {
      setTitle("");
      setBody("");
      setImages([]);
      setSpoiler(false);
    });
    if (state.error) showToast(state.error); // it's up, but a photo isn't: said on the thread's page
    router.push(`/post/${state.postId}`);
  }, [state, router]);

  const chars = game === "general" ? [] : CHARACTERS[game];
  return (
    <form
      action={action}
      onSubmit={(e) => {
        setTried(failedPhoto);
        if (failedPhoto) return e.preventDefault();
        keepValuesOnSubmit(action)(e);
      }}
      // Photos can be dropped anywhere on the form; without this the browser opens the file in place of the page.
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        void addImages(Array.from(e.dataTransfer.files));
      }}
      className="form-panel mx-4 my-4"
    >
      <input type="hidden" name="images" value={imagesField(images)} />
      {spoiler && <input type="hidden" name="spoiler" value="on" />}
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{t("feed.thread.title")}</span>
        <input name="title" readOnly={pending} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={THREAD_TITLE_MAX} required minLength={3} placeholder={t("feed.thread.titlePlaceholder")} className="field text-base" />
      </label>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold">{t("feed.thread.flair")}</legend>
        <div className="flex flex-wrap gap-2">
          {FLAIRS.map((f) => (
            <label key={f.key} className="chip">
              <input type="radio" name="flair" value={f.key} checked={flair === f.key} onChange={() => setFlair(f.key)} className="sr-only" />
              {t(flairKey(f.key))}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <select name="game" value={game} onChange={(e) => { setGame(e.target.value as FeedGame); setCharacter(""); setVs(""); }} aria-label={t("feed.compose.game")} className="field w-auto max-w-full py-1.5">
          <option value="general">{t("feed.tab.general")}</option>
          <GameOptions />
        </select>
        {chars.length > 0 && (
          <select name="character" value={character} onChange={(e) => { setCharacter(e.target.value); if (e.target.value === vs) setVs(""); }} aria-label={t("feed.compose.character")} className="field w-auto max-w-full py-1.5">
            <option value="">{t("feed.thread.characterOptional")}</option>
            {chars.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
        )}
        {character && (
          <select name="vs_character" value={vs} onChange={(e) => setVs(e.target.value)} aria-label={t("feed.thread.matchupAgainst")} className="field w-auto max-w-full py-1.5">
            <option value="">{t("feed.thread.vsOptional")}</option>
            {chars.filter((c) => c.key !== character).map((c) => <option key={c.key} value={c.key}>vs {c.name}</option>)}
          </select>
        )}
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{t("feed.thread.post")}</span>
        <textarea
          name="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          readOnly={pending}
          onPaste={(e) => {
            if (!e.clipboardData.files.length || e.clipboardData.types.includes("text/plain")) return;
            e.preventDefault();
            void addImages(Array.from(e.clipboardData.files));
          }}
          rows={10}
          required
          placeholder={t("feed.thread.bodyPlaceholder")}
          className="field resize-y text-base"
        />
        <span className={`self-end text-xs tabular-nums ${remaining < 0 ? "font-semibold text-danger" : remaining < 200 ? "text-brand" : "text-muted"}`}>{remaining}</span>
      </label>

      <DraftImages images={images} setImages={setImages} />
      <div className="flex flex-wrap items-center gap-2">
        <AddPhotoButton full={images.length >= MAX_IMAGES} onFiles={addImages} />
        <label className="flex min-h-8 items-center gap-2 text-sm">
          <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} className="h-4 w-4" />
          {t("feed.thread.spoiler")}
        </label>
        {spoiler && <span className="w-full text-meta text-muted">{t("feed.thread.spoilerNote")}</span>}
        <button disabled={pending || uploading || remaining < 0} aria-busy={pending || uploading} className="btn btn-md btn-primary ml-auto">
          {pending ? t("share.posting") : uploading ? t("feed.compose.addingPhotos") : t("feed.thread.postThread")}
        </button>
      </div>
      {message && <p role="alert" className="text-sm text-danger">{message}</p>}
      <p className="text-meta text-muted">{t("feed.thread.rules")}</p>
    </form>
  );
}
