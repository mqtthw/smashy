"use client";

import Icon from "@/components/ui/Icon";
import { startTransition, useRef, useState } from "react";
import { votePoll } from "@/app/feed-actions";
import { runAction } from "@/components/ui/Toaster";
import type { Poll } from "@/lib/posts";
import { useT } from "@/lib/i18n/client";
import SignInLink from "@/components/ui/SignInLink";

function timeLeft(closesAt: string, now: number, t: ReturnType<typeof useT>): string {
  const s = Date.parse(closesAt) / 1000 - now;
  if (s <= 0) return t("feed.poll.final");
  if (s < 3600) return t("feed.poll.minLeft", { n: Math.max(1, Math.round(s / 60)) });
  if (s < 85500) return t("feed.poll.hoursLeft", { n: Math.max(1, Math.round(s / 3600)) });
  return t("feed.poll.daysLeft", { n: Math.max(1, Math.round(s / 86400)) });
}

/** The poll with your vote added. */
export function withVote(poll: Poll, choice: number): Poll {
  return { ...poll, counts: poll.counts.map((c, i) => (i === choice ? c + 1 : c)), total: poll.total + 1, myChoice: choice };
}

/** A poll: tap a choice to vote (once). Results show after you vote, or when it closes. */
export default function PollCard({ postId, poll, now, signedIn, isMine }: { postId: string; poll: Poll; now: number; signedIn: boolean; isMine: boolean }) {
  const t = useT();
  // Keeps its own state like the heart (voting doesn't reload the feed); a newer poll from the page replaces it.
  const [state, setState] = useState(poll);
  const [seen, setSeen] = useState(poll);
  if (seen !== poll) {
    setSeen(poll);
    setState(poll);
  }
  const closed = Date.parse(state.closesAt) / 1000 <= now;
  const showResults = closed || state.myChoice !== null || isMine;
  const lead = Math.max(...state.counts);

  // The bars grow out only for a vote made here, not for results that were already showing (round 1625).
  const [voted, setVoted] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const vote = (choice: number) => {
    setVoted(true);
    box.current?.focus({ preventScroll: true }); // the pressed button turns into a result: keep the keyboard's place
    const before = state;
    setState(withVote(before, choice));
    startTransition(async () => {
      let counted: number | undefined;
      const ok = await runAction(async () => {
        const res = await votePoll(postId, choice);
        counted = res.choice;
        return res;
      });
      // A refused vote (the poll closed meanwhile) puts the choices back, with a notice.
      if (!ok) setState(before);
      // An earlier vote was saved after all (its answer got lost): that one counts, so it gets the check mark.
      else if (counted !== undefined && counted !== choice) setState(withVote(before, counted));
    });
  };

  return (
    <div ref={box} tabIndex={-1} className="mt-2 flex flex-col gap-1.5 outline-none" role="group" aria-label={t("feed.poll.legend")}>
      {state.options.map((opt, i) => {
        const pct = state.total ? Math.round((state.counts[i] / state.total) * 100) : 0;
        if (showResults) {
          return (
            <div key={i} className="relative flex min-h-10 flex-col justify-center overflow-hidden rounded-[3px] bg-[rgb(168_178_240/0.1)] px-3 py-1.5 text-sm">
              <div
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 origin-left ${voted ? "motion-safe:transition-[scale] motion-safe:duration-300 motion-safe:ease-out motion-safe:starting:scale-x-0" : ""} ${closed && state.counts[i] === lead && lead > 0 ? "bg-brand/25" : "bg-[#3b4282]"}`}
                style={{ width: `${pct}%` }}
              />
              <span className="relative flex justify-between gap-2">
                <span className={`min-w-0 break-words ${state.myChoice === i ? "font-semibold" : ""}`}>
                  {opt}
                  {state.myChoice === i && <span role="img" aria-label={t("feed.poll.yourVote")} className={`ml-1 inline-block ${voted ? "hit-pop" : ""}`}><Icon name="check" /></span>}
                </span>
                <span className="font-semibold tabular-nums">{pct}%</span>
              </span>
            </div>
          );
        }
        return signedIn ? (
          <button key={i} type="button" onClick={() => vote(i)} className="min-h-10 min-w-0 break-words rounded-[3px] bg-[var(--btn-quiet)] px-3 py-1.5 text-left text-sm font-semibold hover:bg-[var(--btn-quiet-hi)]">
            {opt}
          </button>
        ) : (
          <SignInLink key={i} className="flex min-h-10 items-center rounded-[3px] bg-[var(--btn-quiet)] px-3 py-1.5 text-sm hover:bg-[var(--btn-quiet-hi)]">
            {opt}
          </SignInLink>
        );
      })}
      <p className="text-meta text-muted">
        {t("feed.poll.votes", { n: state.total })} · {timeLeft(state.closesAt, now, t)}
        {!signedIn && !closed && ` · ${t("feed.poll.signIn")}`}
      </p>
    </div>
  );
}
