"use client";

import Icon from "@/components/ui/Icon";
import { useEffect, useRef, useState, useTransition } from "react";
import { useSharedPostState } from "@/lib/sharedPostState";
import { usePathname, useRouter } from "next/navigation";
import { deletePost, dismissPost, editPost, reportPost, setPinnedPost, setPostGame, toggleBookmark } from "@/app/feed-actions";
import GameOptions from "@/components/GameOptions";
import { GAMES, isGameKey } from "@/lib/games";
import { POST_MAX_LENGTH } from "@/lib/postConstants";
import { runAction, showToast } from "@/components/ui/Toaster";
import { useDismiss } from "@/lib/useDismiss";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/base";

const REASONS: { value: string; label: MessageKey }[] = [
  { value: "spam", label: "report.spam" },
  { value: "harassment", label: "report.harassment" },
  { value: "inappropriate", label: "feed.menu.inappropriate" },
  { value: "off_topic", label: "report.offTopic" },
  { value: "other", label: "report.other" },
];

/** Where the keyboard goes when a post leaves the list: the next post, or the page (not back to the top of it). */
function placeAfter(card: Element | null | undefined): () => void {
  const posts = [...document.querySelectorAll("article")];
  const next = card ? posts.slice(posts.indexOf(card as HTMLElement) + 1).find((a) => a.getClientRects().length > 0) : undefined; // not one on a hidden page or tab (round 630)
  return () => {
    const target = (next?.isConnected && next.querySelector<HTMLElement>("a[href], button")) || document.querySelector<HTMLElement>("main");
    if (target?.tagName === "MAIN" && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target?.focus({ preventScroll: true });
  };
}

/** "..." menu: save, pin (yours), delete (yours), or not interested / report (someone else's). */
export default function PostMenu({
  postId,
  isMine,
  afterDelete,
  saved = false,
  pinned = false,
  canPin = false,
  editableBody = null,
  editMax = POST_MAX_LENGTH,
  game = null,
}: {
  postId: string;
  isMine: boolean;
  afterDelete?: string;
  saved?: boolean;
  pinned?: boolean;
  canPin?: boolean;
  editableBody?: string | null; // your post, still within its 15-minute edit window
  editMax?: number; // 500 for posts, more for discussion threads
  game?: string | null; // your top-level post's game ("general" or a game key): offers "Change game"
}) {
  const t = useT();
  const [open, setOpen] = useState<null | "menu" | "report" | "edit" | "game">(null);
  const [newGame, setNewGame] = useState(game ?? "general");
  const [draft, setDraft] = useState(editableBody ?? "");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [reported, setReported] = useState(false);
  const [pending, startTransition] = useTransition();
  const box = useDismiss(open !== null, () => setOpen(null));
  // Saving keeps its own state (no page reload, so a ranked feed doesn't reshuffle); only the Saved
  // page reloads, so an unsaved post drops out of the list.
  // Shared by every copy of the post on screen (the Feed's game tabs, round 638).
  const [isSaved, setIsSaved] = useSharedPostState(`save:${postId}`, saved);
  const pathname = usePathname();
  const router = useRouter();

  // Closing puts the keyboard back on ⋯: what was pressed in the menu is gone (round 1625).
  const toggle = useRef<HTMLButtonElement>(null);
  // Not when the person has moved on while it was saving, to another box on the page or another part of this menu:
  // on a slow connection that took the cursor, and a phone's keyboard, away from what they were typing.
  const showing = useRef(open);
  useEffect(() => {
    showing.current = open;
  }, [open]);
  const here = () => {
    const at = document.activeElement;
    return !at || at === document.body || !!box.current?.contains(at);
  };
  const close = () => {
    if (showing.current && showing.current !== open) return;
    setOpen(null);
    if (here()) toggle.current?.focus({ preventScroll: true });
  };

  return (
    <div ref={box} className="relative">
      <button
        ref={toggle}
        type="button"
        aria-label={t("feed.menu.more")}
        aria-expanded={open !== null}
        onClick={() => setOpen(open ? null : "menu")}
        className="tap-over -my-2 rounded-[3px] px-3 py-2 text-muted hover:bg-surface hover:text-foreground"
      >
        <Icon name="more" />
      </button>

      {open === "menu" && (
        <div className="menu-pop absolute right-0 z-10 mt-1 w-44 pop-panel p-1 text-sm">
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                if (await runAction(() => toggleBookmark(postId, !isSaved))) {
                  showToast(isSaved ? t("feed.menu.removedSaved") : t("feed.menu.saved"));
                  setIsSaved(!isSaved);
                  if (pathname.startsWith("/saved")) router.refresh();
                }
                close();
              })
            }
            className="w-full rounded-lg px-3 py-2 text-left disabled:opacity-50 hover:bg-surface"
          >
            {isSaved ? t("feed.menu.unsave") : t("feed.menu.save")}
          </button>
          {isMine && canPin && (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  if (await runAction(() => setPinnedPost(pinned ? null : postId))) showToast(pinned ? t("feed.menu.unpinned") : t("feed.menu.pinned"));
                  close();
                })
              }
              className="w-full rounded-lg px-3 py-2 text-left disabled:opacity-50 hover:bg-surface"
            >
              {pinned ? t("feed.menu.unpin") : t("feed.menu.pin")}
            </button>
          )}
          {isMine && editableBody !== null && (
            <button type="button" onClick={() => setOpen("edit")} className="w-full rounded-lg px-3 py-2 text-left disabled:opacity-50 hover:bg-surface">
              {t("feed.menu.edit")}
            </button>
          )}
          {isMine && game !== null && (
            <button type="button" onClick={() => { setNewGame(game); setOpen("game"); }} className="w-full rounded-lg px-3 py-2 text-left disabled:opacity-50 hover:bg-surface">
              {t("feed.menu.changeGame")}
            </button>
          )}
          {isMine ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!window.confirm(t("feed.menu.deleteConfirm"))) return;
                startTransition(async () => {
                  const moveOn = placeAfter(box.current?.closest("article"));
                  // It used to say nothing either way: a failed delete looked like a finished one (round 1625).
                  if (!(await runAction(() => deletePost(postId, afterDelete)))) return;
                  showToast(t("feed.menu.deleted"));
                  if (here()) moveOn();
                });
              }}
              className="w-full rounded-lg px-3 py-2 text-left disabled:opacity-50 text-danger hover:bg-surface"
            >
              {t("feed.menu.delete")}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const ok = await runAction(() => dismissPost(postId));
                    const stayed = here();
                    close();
                    if (!ok) return;
                    showToast(t("feed.menu.dismissed"));
                    // In a list, the post just goes away (no reload, so For You doesn't reshuffle).
                    const card = pathname.startsWith("/post/") ? null : box.current?.closest("article");
                    if (card instanceof HTMLElement) {
                      const moveOn = placeAfter(card);
                      card.hidden = true;
                      if (stayed) moveOn();
                    }
                  })
                }
                className="w-full rounded-lg px-3 py-2 text-left disabled:opacity-50 hover:bg-surface"
              >
                {t("feed.menu.notInterested")}
              </button>
              {reported ? (
                <p className="px-3 py-2 text-muted">{t("feed.menu.reported")}</p>
              ) : (
                <button type="button" onClick={() => setOpen("report")} className="w-full rounded-lg px-3 py-2 text-left hover:bg-surface">
                  {t("feed.menu.report")}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {open === "edit" && (
        <div className="menu-pop absolute right-0 z-10 mt-1 w-80 max-w-[85vw] pop-panel p-3 text-sm">
          <p className="mb-2 font-semibold">{t("feed.menu.edit")}</p>
          <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={editMax} rows={editMax > POST_MAX_LENGTH ? 12 : 4} className="w-full field resize-y p-2" aria-label={t("feed.menu.postText")} />
          <p className="mt-1 text-meta text-muted">{t("feed.menu.editNote")}</p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={close} className="btn btn-sm btn-ghost">{t("common.cancel")}</button>
            <button
              type="button"
              disabled={pending || !draft.trim() || draft === editableBody}
              onClick={() =>
                startTransition(async () => {
                  if (await runAction(() => editPost(postId, draft))) close();
                })
              }
              className="btn btn-sm btn-primary"
            >
              {t("common.save")}
            </button>
          </div>
        </div>
      )}

      {open === "game" && (
        <div className="menu-pop absolute right-0 z-10 mt-1 w-72 max-w-[85vw] pop-panel p-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t("feed.menu.changeGame")}</span>
            <select autoFocus value={newGame} onChange={(e) => setNewGame(e.target.value)} className="field py-1.5">
              <option value="general">{t("feed.tab.general")}</option>
              <GameOptions />
            </select>
          </label>
          <p className="mt-1 text-meta text-muted">{t("feed.menu.changeGameNote")}</p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={close} className="btn btn-sm btn-ghost">{t("common.cancel")}</button>
            <button
              type="button"
              disabled={pending || newGame === game}
              onClick={() =>
                startTransition(async () => {
                  if (await runAction(() => setPostGame(postId, newGame))) {
                    showToast(t("feed.menu.gameChanged", { game: isGameKey(newGame) ? GAMES[newGame].short : t("feed.tab.general") }));
                    close();
                  }
                })
              }
              className="btn btn-sm btn-primary"
            >
              {t("common.save")}
            </button>
          </div>
        </div>
      )}

      {open === "report" && (
        <div className="menu-pop absolute right-0 z-10 mt-1 w-72 max-w-[85vw] pop-panel p-3 text-sm">
          <p id={`why-${postId}`} className="mb-2 font-semibold">{t("feed.menu.why")}</p>
          <div role="radiogroup" aria-labelledby={`why-${postId}`} className="flex flex-col">
            {REASONS.map((r, i) => (
              <label key={r.value} className="flex cursor-pointer items-center gap-2 py-1.5 pointer-coarse:min-h-10">
                <input type="radio" autoFocus={i === 0} name={`reason-${postId}`} value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} />
                {t(r.label)}
              </label>
            ))}
          </div>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder={t("feed.menu.anythingElse")}
            aria-label={t("feed.menu.anythingElse")}
            className="mt-2 w-full field p-2"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={close} className="btn btn-sm btn-ghost">{t("common.cancel")}</button>
            <button
              type="button"
              disabled={!reason || pending}
              onClick={() =>
                startTransition(async () => {
                  // On failure a notice says why and the form stays open to try again.
                  if (!(await runAction(() => reportPost(postId, reason, details)))) return;
                  setReported(true);
                  showToast(t("feed.menu.reported"));
                  close();
                })
              }
              className="btn btn-sm btn-inverse"
            >
              {t("report.button")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
