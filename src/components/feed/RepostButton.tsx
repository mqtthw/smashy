"use client";

import Icon from "@/components/ui/Icon";
import { startTransition, useRef, useState } from "react";
import { useSharedPostState } from "@/lib/sharedPostState";
import { useDismiss } from "@/lib/useDismiss";
import { onlyWhenClosed, useModalDialog } from "@/lib/useModalDialog";
import { toggleRepost } from "@/app/feed-actions";
import { runAction } from "@/components/ui/Toaster";
import type { FeedGame } from "@/lib/postConstants";
import dynamic from "next/dynamic";
import { useT } from "@/lib/i18n/client";

// The post box (for "Quote") loads when someone first quotes (round 569): every post on every page
// has this button, so it was part of the first download even for visitors who can't post.
const PostComposer = dynamic(() => import("./PostComposer"));
import { hitSpark } from "@/lib/hitSpark";
import SignInLink from "@/components/ui/SignInLink";
import { sendPress } from "./LikeButton";

/**
 * The "Quote post" window. A real dialog: the keyboard stays inside it, Escape closes it, and
 * screen readers announce it (it used to be a plain box drawn over the page, so Tab walked through
 * the feed behind it and Escape did nothing). Clicking outside it closes it too.
 */
function QuoteDialog({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  const dialog = useModalDialog();
  return (
    <dialog
      ref={dialog}
      onClose={onlyWhenClosed(onClose)}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      aria-label={t("feed.repost.quoteTitle")}
      className="m-auto mt-20 w-[calc(100%-2rem)] max-w-lg card-cut p-0 text-foreground"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <span className="font-bold">{t("feed.repost.quoteTitle")}</span>
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t("common.close")} className="-m-2 p-2 text-muted"><Icon name="close" /></button>
      </div>
      {children}
    </dialog>
  );
}

/** 🔁 button: Repost / Undo repost, or Quote (write a post that embeds this one). */
export default function RepostButton({
  postId,
  reposted,
  count,
  signedIn,
  game,
}: {
  postId: string;
  reposted: boolean;
  count: number;
  signedIn: boolean;
  game: FeedGame;
}) {
  const t = useT();
  // Keeps its own state like the heart (reposting doesn't reload the feed); new numbers from the page
  // replace it. Shared by every copy of the post on screen (round 638).
  const [state, setState] = useSharedPostState(`repost:${postId}`, { reposted, count });
  const [menu, setMenu] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const box = useDismiss(menu, () => setMenu(false));
  const toggle = useRef<HTMLButtonElement>(null);
  // The pressed line goes away with the menu: the keyboard goes back to the button, not to the top of the page.
  // For Quote that's before the window opens, so closing the window comes back here too.
  const closeMenu = () => {
    toggle.current?.focus({ preventScroll: true });
    setMenu(false);
  };

  // The number is part of the name, as on the heart (LikeButton).
  const named = (label: string) => (state.count > 0 ? `${label}, ${state.count}` : label);

  const icon = (
    <>
      <Icon name="repost" className="h-5 w-5" />
      <span>{state.count > 0 ? state.count : ""}</span>
    </>
  );

  if (!signedIn) {
    return (
      <SignInLink aria-label={named(t("feed.repost.signIn"))} className="-m-2.5 flex items-center gap-1.5 p-2.5 text-muted hover:text-repost">
        {icon}
      </SignInLink>
    );
  }

  return (
    <div ref={box} className="relative">
      <button
        ref={toggle}
        type="button"
        aria-label={named(state.reposted ? t("feed.repost.optionsReposted") : t("feed.repost.options"))}
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
        className={`-m-2.5 flex items-center gap-1.5 p-2.5 ${state.reposted ? "text-repost" : "text-muted hover:text-repost"}`}
      >
        {icon}
      </button>
      {menu && (
        <div className="menu-pop absolute left-0 z-10 mt-1 w-40 pop-panel p-1 text-sm">
          <button
            type="button"
            onClick={() => {
              closeMenu();
              if (!state.reposted) hitSpark(box.current?.querySelector("svg"));
              const next = !state.reposted;
              const guess = { reposted: next, count: Math.max(0, state.count + (next ? 1 : -1)) };
              setState(guess);
              startTransition(async () => {
                const back = await sendPress(`repost:${postId}`, state, guess, () => runAction(() => toggleRepost(postId, next)));
                if (back) setState(back);
              });
            }}
            className="w-full rounded-lg px-3 py-2 text-left hover:bg-surface"
          >
            {state.reposted ? t("feed.repost.undo") : t("feed.repost.repost")}
          </button>
          <button
            type="button"
            onClick={() => {
              closeMenu();
              setQuoting(true);
            }}
            className="w-full rounded-lg px-3 py-2 text-left hover:bg-surface"
          >
            {t("feed.repost.quote")}
          </button>
        </div>
      )}
      {quoting && (
        <QuoteDialog onClose={() => setQuoting(false)}>
          <PostComposer quoteOf={postId} defaultGame={game} placeholder={t("feed.repost.take")} onPosted={() => setQuoting(false)} />
        </QuoteDialog>
      )}
    </div>
  );
}
