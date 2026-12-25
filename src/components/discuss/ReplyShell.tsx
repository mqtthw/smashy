"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useT } from "@/lib/i18n/client";
import { Bone } from "@/components/ui/Skeleton";

// The reply box loads when someone first taps Reply (round 569), not with every thread.
const PostComposer = dynamic(() => import("@/components/feed/PostComposer"), { loading: () => <Bone className="h-28 rounded-xl" /> });

/** One reply in a thread, with a "Reply" button that opens a reply box right under it. */
export default function ReplyShell({
  card,
  threadId,
  replyId,
  replyToTag,
  signedIn,
  children,
}: {
  card: React.ReactNode;
  threadId: string;
  replyId: string;
  replyToTag: string;
  signedIn: boolean;
  children?: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div>
      {card}
      {signedIn && (
        <div className="-mt-2 pb-2 pl-[4.25rem]">
          <button ref={button} type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="relative text-meta font-semibold text-muted before:absolute before:-inset-x-3 before:-inset-y-2.5 hover:text-foreground">
            {open ? t("common.cancel") : t("feed.compose.reply")}
          </button>
        </div>
      )}
      {open && (
        <div ref={box} className="rise card mb-3 ml-12 mr-3">
          <PostComposer autoFocus parentId={threadId} replyTo={replyId} placeholder={t("feed.post.replyTo", { name: replyToTag })} onPosted={() => {
              // The box goes away: back to where it was opened, unless the cursor has moved on (a slow connection).
              const at = document.activeElement;
              if (!at || at === document.body || box.current?.contains(at)) button.current?.focus({ preventScroll: true });
              setOpen(false);
            }} />
        </div>
      )}
      {children}
    </div>
  );
}
