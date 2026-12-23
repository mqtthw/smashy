"use client";

import Icon from "@/components/ui/Icon";
import { localeFor } from "@/lib/i18n/base";
import { useState } from "react";
import { hitSpark } from "@/lib/hitSpark";
import { toggleReelLike } from "@/app/reels/actions";
import { runAction } from "@/components/ui/Toaster";
import { useLang, useT } from "@/lib/i18n/client";
import SignInLink from "@/components/ui/SignInLink";

/** The clip page's like button (same likes as in Reels). Keeps its own state, so it doesn't snap back. */
export default function ClipLikeButton({ clipId, liked, count, signedIn }: { clipId: string; liked: boolean; count: number; signedIn: boolean }) {
  const [state, setState] = useState({ liked, count });
  const [busy, setBusy] = useState(false);
  const [tapped, setTapped] = useState(false); // the heart pops only for a tap here
  const t = useT();
  const lang = useLang();
  const heart = (
    <Icon name="heart" filled={state.liked} className={`h-5 w-5 ${state.liked ? `text-like ${tapped ? "hit-pop" : ""}` : ""}`} />
  );
  const label = state.count > 0 ? new Intl.NumberFormat(localeFor(lang), { notation: "compact" }).format(state.count) : t("media.reels.like");
  if (!signedIn) {
    return <SignInLink aria-label={t("media.reels.signInToLike")} className="btn btn-sm btn-outline gap-1.5">{heart}{label}</SignInLink>;
  }
  return (
    <button
      type="button"
      aria-pressed={state.liked}
      aria-label={t(state.liked ? "media.reels.unlike" : "media.reels.like")}
      aria-disabled={busy} // not "disabled": that would drop the keyboard's place for a moment (round 1625)
      onClick={async (e) => {
        if (busy) return;
        const before = state;
        const next = !state.liked;
        setTapped(true);
        if (next) hitSpark(e.currentTarget.querySelector("svg"));
        setState({ liked: next, count: state.count + (next ? 1 : -1) });
        setBusy(true);
        const ok = await runAction(() => toggleReelLike(clipId, next));
        setBusy(false);
        if (!ok) setState(before); // put it back if it didn't save
      }}
      className="btn btn-sm btn-outline gap-1.5"
    >
      {heart}
      {label}
    </button>
  );
}
