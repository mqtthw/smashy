"use client";

import Icon from "@/components/ui/Icon";
import { startTransition, useState } from "react";
import { hitSpark } from "@/lib/hitSpark";
import { useSharedPostState } from "@/lib/sharedPostState";
import { toggleLike } from "@/app/feed-actions";
import { runAction } from "@/components/ui/Toaster";
import { useT } from "@/lib/i18n/client";
import SignInLink from "@/components/ui/SignInLink";

export default function LikeButton({
  postId,
  liked,
  count,
  signedIn,
}: {
  postId: string;
  liked: boolean;
  count: number;
  signedIn: boolean;
}) {
  const t = useT();
  // The heart updates instantly and keeps its own state (liking doesn't reload the feed, so a ranked
  // For You doesn't reshuffle under your thumb); it takes new numbers when the page sends them. Every
  // copy of the post on screen (the Feed's game tabs) shows the same heart (round 638).
  const [state, setState] = useSharedPostState(`like:${postId}`, { liked, count });

  // The heart pops (and the number rolls) only for a tap here, not for hearts that arrive already filled.
  const [tapped, setTapped] = useState(false);

  // The number is part of the name, so voice control and screen readers get what's on screen (round 1625).
  const named = (label: string) => (state.count > 0 ? `${label}, ${state.count}` : label);

  const content = (
    <>
      <Icon name="heart" filled={state.liked} className={`h-5 w-5 ${state.liked ? `text-like ${tapped ? "hit-pop" : ""}` : ""}`} />
      <span key={state.count} className={`tabular-nums ${tapped ? "tick-in" : ""}`}>{state.count > 0 ? state.count : ""}</span>
    </>
  );

  if (!signedIn) {
    return (
      <SignInLink aria-label={named(t("feed.like.signIn"))} className="-m-2.5 flex items-center gap-1.5 p-2.5 text-muted hover:text-like">
        {content}
      </SignInLink>
    );
  }

  return (
    <button
      type="button"
      aria-label={named(t("feed.like.like"))}
      aria-pressed={state.liked}
      onClick={(e) => {
        const before = state;
        const next = !state.liked;
        setTapped(true);
        if (next) hitSpark(e.currentTarget.querySelector("svg"));
        setState({ liked: next, count: Math.max(0, state.count + (next ? 1 : -1)) });
        startTransition(async () => {
          // On failure the heart goes back and a notice says why.
          if (!(await runAction(() => toggleLike(postId, next)))) setState(before);
        });
      }}
      className={`-m-2.5 flex items-center gap-1.5 p-2.5 ${state.liked ? "text-like" : "text-muted hover:text-like"}`}
    >
      {content}
    </button>
  );
}
