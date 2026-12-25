"use client";

// The join window (round 1107). Every "Join Smashy" / "Sign in" link on the site points at /signin; this
// catches those clicks and opens a small window over the page instead, with every way in (JoinPanel.tsx). No page
// load until the person is actually signed in. The /signin page is for links opened in a new tab, the email's own
// link, error messages and the "too young" notice.
import Icon from "@/components/ui/Icon";
import { useEffect, useRef, useState } from "react";
import JoinPanel from "@/components/accounts/JoinPanel";
import { listenForSignIn } from "@/lib/signinTab";
import { joinReason, joinTarget } from "@/lib/joinTarget";
import { useT } from "@/lib/i18n/client";

type Props = { google: boolean; inviteOnly: boolean; emailReady: boolean };

export default function JoinDialog(props: Props) {
  // null: closed. Otherwise the page to come back to after joining ("" for the usual welcome).
  const [next, setNext] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = joinTarget(e, window.location);
      if (target === null) return;
      // Capture on window runs before React's own click handling (on the document), so the link's
      // navigation never starts.
      e.preventDefault();
      e.stopPropagation();
      setNext(target);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);

  // A sign-in tab opened from this window (lib/signinTab.ts): keep waiting for it after the window is
  // closed or the page changes, and for the buttons on the /signin page too.
  useEffect(() => listenForSignIn(), []);

  useEffect(() => {
    if (next !== null && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [next]);

  if (next === null) return null;
  return (
    <dialog
      ref={dialog}
      onClose={() => setNext(null)}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      aria-labelledby="join-title"
      className="card-cut m-auto w-[22rem] max-w-[calc(100vw-2rem)] p-5 text-foreground"
    >
      <JoinSteps {...props} next={next} onClose={() => dialog.current?.close()} />
    </dialog>
  );
}

function JoinSteps({ google, inviteOnly, emailReady, next, onClose }: Props & { next: string; onClose: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="join-title" className="text-xl font-bold">{t("signin.dialog.title")}</h2>
        <button type="button" onClick={onClose} aria-label={t("common.close")} className="btn btn-sm btn-ghost -mr-2 text-lg leading-none"><Icon name="close" /></button>
      </div>
      <p className="-mt-2 text-sm text-muted">{t(joinReason(next))}</p>
      {inviteOnly && <p className="rounded-[3px] bg-surface-2 p-2.5 text-sm">{t("signin.privateBeta")}</p>}
      {/* This window is on every page, so the move to /welcome after Apple's sheet doesn't close it by itself. */}
      <JoinPanel next={next} google={google} emailReady={emailReady} onDone={onClose} />
    </div>
  );
}
