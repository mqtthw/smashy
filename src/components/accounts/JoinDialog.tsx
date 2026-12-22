"use client";

// The join window (round 1107). Every "Join Smashy" / "Sign in" link on the site points at /signin; this
// catches those clicks and opens a small window over the page instead: round icons for Discord, Google
// (website only) and Apple (iPhone app only), then an email box, and the code from the email typed into the
// same window. No page load until the person is actually signed in. The /signin page stays as it was, for
// links opened in a new tab, the email's own link, error messages and the "too young" notice.
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { signInWithEmail, verifyEmailCode, type CodeState, type FormState } from "@/app/signin/actions";
import { AppleSignInButton, GoogleMark, ProviderForm, ResendButton, SignInTabNote, WebOnly } from "@/app/signin/forms";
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
      className="m-auto w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-background p-5 text-foreground backdrop:bg-black/60"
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
        <h2 id="join-title" className="text-xl font-bold">{t("signin.pageTitle")}</h2>
        <button type="button" onClick={onClose} aria-label={t("common.close")} className="btn btn-sm btn-ghost -mr-2 text-lg leading-none">✕</button>
      </div>
      <p className="-mt-2 text-sm text-muted">{t(joinReason(next))}</p>
      {inviteOnly && <p className="rounded-lg bg-surface p-2.5 text-sm">{t("signin.privateBeta")}</p>}

      <div className="flex flex-wrap justify-center gap-4">
        <AppleSignInButton next={next} compact />
        <ProviderForm provider="discord" next={next}>
          <IconSubmit label={t("signin.discord")} className="bg-[#5865F2] text-white">
            <DiscordMark />
          </IconSubmit>
        </ProviderForm>
        {google && (
          <WebOnly>
            <ProviderForm provider="google" next={next}>
              <IconSubmit label={t("signin.google")} className="border border-[#dadce0] bg-white">
                <GoogleMark />
              </IconSubmit>
            </ProviderForm>
          </WebOnly>
        )}
      </div>
      <SignInTabNote className="-mt-2" />
      {!emailReady && <p className="-mt-2 text-center text-xs text-muted">{t("signin.discordBeta")}</p>}

      <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
        <span className="h-px flex-1 bg-line" />
        {t("signin.dialog.or")}
        <span className="h-px flex-1 bg-line" />
      </div>

      <EmailSteps next={next} />

      <p className="text-xs text-muted">
        {t("signin.agreeBefore")} <Link href="/terms" target="_blank" className="underline">{t("signin.terms")}</Link> {t("signin.and")}{" "}
        <Link href="/privacy" target="_blank" className="underline">{t("signin.privacy")}</Link>{t("common.period")}
      </p>
    </div>
  );
}

/** A round brand icon that submits its form, dimmed while Discord or Google is being opened. */
function IconSubmit({ label, className, children }: { label: string; className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} aria-label={label} title={label} className={`join-icon ${className} ${pending ? "animate-pulse" : ""}`}>
      {children}
    </button>
  );
}

/** Email, then the code from the email, in the same spot. */
function EmailSteps({ next }: { next: string }) {
  const t = useT();
  const [sent, sendAction, sending] = useActionState<FormState, FormData>(signInWithEmail, {});
  const [code, codeAction, checking] = useActionState<CodeState, FormData>(verifyEmailCode, {});
  const [email, setEmail] = useState("");
  // "Use a different email" hides this answer (compared by identity, so the next send shows again).
  const [dismissed, setDismissed] = useState<FormState | null>(null);

  if (sent.sentTo && dismissed !== sent) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm">{t("signin.dialog.codeSent", { email: sent.sentTo })}</p>
        <form action={codeAction} className="flex gap-2">
          <input type="hidden" name="email" value={sent.sentTo} />
          <input
            name="code"
            aria-label={t("signin.dialog.codeLabel")}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={12}
            required
            autoFocus
            placeholder="12345678"
            className="field min-w-0 flex-1 text-center text-lg tracking-widest tabular-nums"
          />
          <button disabled={checking} className="btn btn-md btn-primary shrink-0">{t("signin.codeSubmit")}</button>
        </form>
        {code.error && <p role="alert" className="text-sm text-danger">{code.error}</p>}
        <div className="flex flex-wrap gap-2">
          <ResendButton sent={sent} email={sent.sentTo} next={next} action={sendAction} pending={sending} />
          <button type="button" onClick={() => setDismissed(sent)} className="btn btn-sm btn-ghost">{t("signin.otherEmail")}</button>
        </div>
      </div>
    );
  }

  return (
    <form action={sendAction} className="flex flex-col gap-2">
      <input type="hidden" name="next" value={next} />
      <input
        name="email"
        type="email"
        aria-label={t("signin.dialog.emailLabel")}
        required
        autoComplete="email"
        autoFocus
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="field w-full"
      />
      <button disabled={sending} className="btn btn-md btn-primary w-full">{t("signin.dialog.emailButton")}</button>
      {sent.error && <p role="alert" className="text-sm text-danger">{sent.error}</p>}
    </form>
  );
}

/** Discord's logo (the Simple Icons drawing, CC0). */
function DiscordMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.1.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}
