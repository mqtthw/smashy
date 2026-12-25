"use client";
// Every way in, the same in the join window (JoinDialog.tsx) and on the /signin page (round 1628): Apple (iPhone
// app only), Discord and Google (website only) as buttons that say what they do, then an email box. The code from
// the email is typed in the same spot; the email's link works too.
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { signInWithEmail, verifyEmailCode, type CodeState, type FormState } from "@/app/signin/actions";
import { AppleSignInButton, DiscordMark, GoogleMark, ProviderForm, ResendButton, SignInTabNote, WebOnly } from "@/app/signin/forms";
import { SIGNIN_SENDER } from "@/lib/contact";
import { answerOffline } from "@/lib/answerOffline";
import { keepValuesOnSubmit } from "@/lib/forms";
import { useT } from "@/lib/i18n/client";

/** The codes Smashy's emails carry have 8 digits. */
const CODE_LENGTH = 8;

export default function JoinPanel({ next, google, emailReady, onDone }: { next: string; google: boolean; emailReady: boolean; onDone?: () => void }) {
  const t = useT();
  return (
    <div className="group flex flex-col gap-4">
      {/* Out of the way once a code is on its way; "Use a different email" brings them back. */}
      <div className="flex flex-col gap-2 group-has-[input[name=code]]:hidden">
        <AppleSignInButton next={next} onDone={onDone} />
        <ProviderForm provider="discord" next={next}>
          <ProviderButton label={t("signin.discord")} className="bg-[#5865F2] text-white hover:bg-[#4a57e0]"><DiscordMark /></ProviderButton>
        </ProviderForm>
        {google && (
          <WebOnly>
            <ProviderForm provider="google" next={next}>
              <ProviderButton label={t("signin.google")} className="bg-white text-[#1f1f1f] hover:bg-[#f1f3f4]"><GoogleMark /></ProviderButton>
            </ProviderForm>
          </WebOnly>
        )}
        <SignInTabNote />
        {!emailReady && <p className="text-center text-xs text-muted">{t("signin.discordBeta")}</p>}
      </div>
      <div className="flex items-center gap-3 text-xs text-muted group-has-[input[name=code]]:hidden" aria-hidden>
        <span className="h-px flex-1 bg-line" />
        {t("signin.dialog.or")}
        <span className="h-px flex-1 bg-line" />
      </div>
      <EmailSteps next={next} />
      <p className="text-xs text-muted">
        {t("people.birthday.ageRule")} {t("signin.agreeBefore")} <Link href="/terms" target="_blank" className="underline">{t("signin.terms")}</Link> {t("signin.and")}{" "}
        <Link href="/privacy" target="_blank" className="underline">{t("signin.privacy")}</Link>{t("common.period")}
      </p>
    </div>
  );
}

function ProviderButton({ label, className, children }: { label: string; className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className={`btn btn-lg w-full gap-2 ${className} ${pending ? "animate-pulse" : ""}`}>
      {children}
      {label}
    </button>
  );
}

/** Email, then the code from the email, in the same spot. */
function EmailSteps({ next }: { next: string }) {
  const t = useT();
  // Round 1659: with no connection the reason shows under the box, and the email or code typed stays. The whole page
  // used to turn into the error page.
  const [sent, sendAction, sending] = useActionState<FormState, FormData>(answerOffline(signInWithEmail, () => ({ error: t("common.offline") })), {});
  const [code, codeAction, checking] = useActionState<CodeState, FormData>(answerOffline(verifyEmailCode, () => ({ error: t("common.offline") })), {});
  const [email, setEmail] = useState("");
  // "Use a different email" hides this answer (compared by identity, so the next send shows again).
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const codeBox = useRef<HTMLInputElement>(null);
  const had = useRef(0); // how many digits were in the box before this change
  // A refused code is picked out, ready to be typed over.
  useEffect(() => {
    if (code.error) codeBox.current?.select();
  }, [code]);

  if (sent.sentTo && dismissed !== sent) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status">{t("signin.dialog.codeSent", { email: sent.sentTo })}</p>
        <form action={codeAction} onSubmit={keepValuesOnSubmit(codeAction)} className="flex gap-2">
          <input type="hidden" name="email" value={sent.sentTo} />
          <input
            ref={codeBox}
            name="code"
            aria-label={t("signin.dialog.codeLabel")}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={12}
            required
            autoFocus
            placeholder="12345678"
            onChange={(e) => {
              // Pasted, or filled in by the phone from the email: sent at once. Typed digits wait for the button,
              // since a code can be longer (the store reviewers' has 10).
              const digits = e.target.value.replace(/\D/g, "").length;
              if (!checking && digits === CODE_LENGTH && digits - had.current > 1) e.target.form?.requestSubmit();
              had.current = digits;
            }}
            className="field min-w-0 flex-1 text-center text-lg tracking-widest tabular-nums"
          />
          <button disabled={checking} aria-busy={checking} className="btn btn-md btn-primary shrink-0">{t("signin.codeSubmit")}</button>
        </form>
        {code.error && <p role="alert" className="text-sm text-danger">{code.error}</p>}
        <p className="text-sm text-muted">{t("signin.dialog.spam", { from: SIGNIN_SENDER })}</p>
        <div className="flex flex-wrap gap-2">
          <ResendButton sent={sent} email={sent.sentTo} next={next} action={sendAction} pending={sending} />
          <button type="button" onClick={() => setDismissed(sent)} className="btn btn-sm btn-ghost">{t("signin.otherEmail")}</button>
        </div>
      </div>
    );
  }

  return (
    <form action={sendAction} onSubmit={keepValuesOnSubmit(sendAction)} className="flex flex-col gap-2">
      <input type="hidden" name="next" value={next} />
      <input
        name="email"
        type="email"
        aria-label={t("signin.dialog.emailLabel")}
        required
        autoComplete="email"
        placeholder={t("signin.dialog.emailLabel")}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="field w-full"
      />
      <button disabled={sending} aria-busy={sending} className="btn btn-lg btn-outline w-full">{t("signin.dialog.emailButton")}</button>
      {sent.error && <p role="alert" className="text-sm text-danger">{sent.error}</p>}
    </form>
  );
}
