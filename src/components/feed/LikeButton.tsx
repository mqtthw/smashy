"use client";

import Icon from "@/components/ui/Icon";
import { startTransition, useState } from "react";
import { hitSpark } from "@/lib/hitSpark";
import { useSharedPostState } from "@/lib/sharedPostState";
import { toggleLike } from "@/app/feed-actions";
import { runAction } from "@/components/ui/Toaster";
import { useT } from "@/lib/i18n/client";
import SignInLink from "@/components/ui/SignInLink";

const presses = new Map<string, { saved: unknown; newest: number; waiting: number }>();

/**
 * Sends one press of a button that has already changed on screen. Answers what the button should go back to when it
 * failed, or null to leave it. That's the last thing the server is known to have, not what the button showed before
 * the press: on a bad connection that was another press's guess, so two failed taps left the heart filled. An older
 * press leaves the button to the newer one. `key` names the post's button, so its copies on screen count as one.
 */
export async function sendPress<T>(key: string, shown: T, guess: T, send: () => Promise<boolean>): Promise<T | null> {
  const p = presses.get(key) ?? { saved: shown, newest: 0, waiting: 0 };
  presses.set(key, p);
  const mine = ++p.newest;
  p.waiting++;
  try {
    if (await send()) {
      p.saved = guess;
      return null;
    }
    return mine === p.newest ? (p.saved as T) : null;
  } finally {
    if (--p.waiting === 0) presses.delete(key);
  }
}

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
        const next = !state.liked;
        const guess = { liked: next, count: Math.max(0, state.count + (next ? 1 : -1)) };
        setTapped(true);
        if (next) hitSpark(e.currentTarget.querySelector("svg"));
        setState(guess);
        startTransition(async () => {
          // On failure the heart goes back and a notice says why.
          const back = await sendPress(`like:${postId}`, state, guess, () => runAction(() => toggleLike(postId, next)));
          if (back) setState(back);
        });
      }}
      className={`-m-2.5 flex items-center gap-1.5 p-2.5 ${state.liked ? "text-like" : "text-muted hover:text-like"}`}
    >
      {content}
    </button>
  );
}
