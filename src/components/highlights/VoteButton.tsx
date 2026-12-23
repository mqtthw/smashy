"use client";

import Icon from "@/components/ui/Icon";
import { startTransition, useOptimistic } from "react";
import { toggleVote } from "@/app/highlights/actions";
import { runAction } from "@/components/ui/Toaster";
import { hitSpark } from "@/lib/hitSpark";
import { useT } from "@/lib/i18n/client";
import SignInLink from "@/components/ui/SignInLink";

/** ▲ upvote for highlights. Totals are counted by the database; you can't upvote your own. */
export default function VoteButton({
  highlightId,
  voted,
  count,
  signedIn,
  isMine,
}: {
  highlightId: string;
  voted: boolean;
  count: number;
  signedIn: boolean;
  isMine: boolean;
}) {
  const t = useT();
  const [state, setOptimistic] = useOptimistic({ voted, count });
  const body = (
    <>
      <span aria-hidden="true"><Icon name="triangleUp" /></span>
      {/* No "0" (round 1256): a row of zeros read as "nobody uses this" to a new visitor. The arrow alone still invites a vote. */}
      {state.count > 0 && <span className="text-sm font-semibold">{state.count}</span>}
    </>
  );
  const base = "vote";

  if (!signedIn) {
    return <SignInLink aria-label={t("media.hl.signInToUpvote")} className={base}>{body}</SignInLink>;
  }
  if (isMine) {
    return <span className={base} title={t("media.hl.upvotesOnYours")}>{body}</span>;
  }
  return (
    <button
      type="button"
      aria-pressed={state.voted}
      aria-label={t(state.voted ? "media.hl.removeUpvote" : "media.hl.upvote")}
      onClick={(e) => {
        const next = !state.voted;
        if (next) hitSpark(e.currentTarget);
        startTransition(async () => {
          setOptimistic({ voted: next, count: state.count + (next ? 1 : -1) });
          await runAction(() => toggleVote(highlightId, next));
        });
      }}
      className={base}
    >
      {body}
    </button>
  );
}
