"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { signInWithAppleToken, signInWithDiscord, signInWithGoogle, type FormState } from "./actions";
import { SIGNIN_TAB_EVENT, openSignInTab, type SignInProvider } from "@/lib/signinTab";
import { appPlatform } from "@/lib/nativePush";
import { useT } from "@/lib/i18n/client";

/**
 * A Discord or Google button's form. On a computer the click opens Discord or Google in a new tab, so
 * this page stays put (lib/signinTab.ts); otherwise the form goes ahead in this tab as it always did.
 */
export function ProviderForm({ provider, next = "", children }: { provider: SignInProvider; next?: string; children: React.ReactNode }) {
  return (
    <form
      action={provider === "google" ? signInWithGoogle : signInWithDiscord}
      onSubmit={(e) => {
        if (openSignInTab(provider, next)) e.preventDefault();
      }}
    >
      <input type="hidden" name="next" value={next} />
      <WhileLeaving>{children}</WhileLeaving>
    </form>
  );
}

/** Greys the button out from the tap until Discord or Google opens: on a phone nothing showed for a second or two. */
function WhileLeaving({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <fieldset disabled={pending} aria-busy={pending} className="contents">{children}</fieldset>;
}

/** Says so while a sign-in tab opened from this tab is open (the join window, on every page, waits for it). */
export function SignInTabNote({ className = "" }: { className?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(SIGNIN_TAB_EVENT, onOpen);
    return () => window.removeEventListener(SIGNIN_TAB_EVENT, onOpen);
  }, []);
  return open ? <p role="status" className={`text-center text-sm text-muted ${className}`}>{t("signin.tab.finish")}</p> : null;
}

/** Supabase sends one email a minute to the same address, so "Send again" waits that long after each send. */
const RESEND_WAIT_S = 60;

export function ResendButton({ sent, email, next, action, pending }: {
  sent: FormState; email: string; next: string; action: (f: FormData) => void; pending: boolean;
}) {
  const t = useT();
  const [left, setLeft] = useState(RESEND_WAIT_S);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- each new answer from the server restarts the wait
    setLeft(RESEND_WAIT_S);
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [sent]);
  return (
    <form action={action}>
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="next" value={next} />
      <button disabled={pending || left > 0} className="btn btn-sm btn-outline tabular-nums">
        {left > 0 ? t("signin.sendAgainIn", { s: left }) : t("signin.sendAgain")}
      </button>
    </form>
  );
}

/** Shown on the website only, not inside the store apps (Google sign-in doesn't work there). */
export function WebOnly({ children }: { children: React.ReactNode }) {
  const [inApp, setInApp] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- whether this is the app is only known in the browser
    setInApp(appPlatform() !== null);
  }, []);
  return inApp ? null : <>{children}</>;
}

/** Google's "G", in its own colours (Google's sign-in branding asks for it on the button). */
export function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20" className="shrink-0">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Discord's logo (the Simple Icons drawing, CC0). */
export function DiscordMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" className="shrink-0" fill="currentColor">
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.1.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

type AppleSignInPlugin = { authorize: (o: { nonce: string }) => Promise<{ identityToken: string; authorizationCode?: string }> };
const applePlugin = () =>
  (window as Window & { Capacitor?: { Plugins?: { AppleSignIn?: AppleSignInPlugin } } }).Capacitor?.Plugins?.AppleSignIn ?? null;

/** A random value for this one sign-in; Apple gets its SHA-256, Supabase checks the token against it. */
async function nonces(): Promise<{ raw: string; hashed: string }> {
  const raw = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return { raw, hashed: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("") };
}

/**
 * Sign in with Apple, shown only inside the iPhone app (builds from round 431 on carry the native
 * part). Apple requires it next to Discord sign-in there (guideline 4.8).
 * `onDone` runs once they're in, as the page moves on (the join window closes itself).
 */
export function AppleSignInButton({ next = "", onDone }: { next?: string; onDone?: () => void }) {
  const [plugin, setPlugin] = useState<AppleSignInPlugin | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = useT();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the app's plugins only exist in the browser
    if (appPlatform() === "ios") setPlugin(applePlugin());
  }, []);
  if (!plugin) return null;

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const { raw, hashed } = await nonces();
      const { identityToken, authorizationCode } = await plugin.authorize({ nonce: hashed });
      const res = await signInWithAppleToken(identityToken, raw, next, authorizationCode);
      if (res?.error) setError(res.error);
    } catch (e) {
      // Closing Apple's sheet isn't an error. (A successful sign-in leaves by redirect, which ends up here
      // only as Next's own redirect signal: rethrow it.)
      const code = (e as { code?: string })?.code;
      if (code === "canceled") return;
      if (code !== "failed" && (e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) {
        onDone?.();
        throw e;
      }
      setError(t("signin.appleFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => void signIn()} disabled={busy} className="btn btn-lg w-full bg-black text-white hover:opacity-90 dark:bg-white dark:text-black">
        <span aria-hidden></span> {t("signin.apple")}
      </button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
