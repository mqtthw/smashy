// Discord and Google sign-in in a new tab, so the Smashy tab stays where it was (Matthew, 2026-12-02).
//
// The click opens a new tab at /auth/start, which sends it on to Discord or Google. They come back to
// /auth/callback as always; a short-lived cookie tells it this is the new tab, so it goes to /auth/done
// instead of onward. That page tells the tab that started it (a BroadcastChannel, same site only), which
// answers and moves itself on, signed in; the new tab then closes itself. If the first tab doesn't answer
// (it was closed), the new tab carries on to /welcome as before.
//
// Phones, tablets, the store apps and the installed web app keep the old same-tab way: a new tab there
// is a jump to another app or a tab that can't close itself. So does any browser that blocks the new tab.
import { safeReturnPath } from "@/lib/returnTo";

export type SignInProvider = "discord" | "google";

export const SIGNIN_TAB_COOKIE = "smashy_signin_tab";
export const SIGNIN_TAB_MAX_AGE = 60 * 10; // ten minutes to finish at Discord or Google
export const SIGNIN_CHANNEL = "smashy-signin";
/** A window event: this tab has just opened a sign-in tab (the "finish in the new tab" line listens). */
export const SIGNIN_TAB_EVENT = "smashy:signin-tab";
const OPENED_KEY = "smashy.signinTab";
const OPENED_MAX_AGE_MS = 30 * 60 * 1000;

export type SignInTabMessage = { type: "done"; needsSetup: boolean } | { type: "ack" };

export const isSignInProvider = (v: unknown): v is SignInProvider => v === "discord" || v === "google";

/** What Supabase is asked for; the same for the new tab (/auth/start) and the same-tab buttons. */
export function oauthRequest(provider: SignInProvider, origin: string) {
  const redirectTo = `${origin}/auth/callback?next=/welcome`;
  // Google: let people pick which account, instead of silently using the last one (round 658).
  return provider === "google"
    ? { provider, options: { redirectTo, queryParams: { prompt: "select_account" } } }
    : { provider, options: { redirectTo } };
}

/** The address the new tab opens. */
export function startPath(provider: SignInProvider, next: string): string {
  const safe = safeReturnPath(next);
  return `/auth/start?provider=${provider}${safe ? `&next=${encodeURIComponent(safe)}` : ""}`;
}

/** A new tab only where it helps: a computer's browser. */
export function wantsNewTab(env: { inApp: boolean; mouse: boolean; installed: boolean }): boolean {
  return !env.inApp && env.mouse && !env.installed;
}

/**
 * Where the tab that started sign-in goes once the new tab says it's done; null means "reload this page".
 * A new account goes to /welcome to pick a tag (the return cookie brings it back afterwards).
 */
export function afterSignInTarget(o: { needsSetup: boolean; next: string; here: string }): string | null {
  if (o.needsSetup) return "/welcome";
  const onSignIn = /^\/signin(\?|$)/.test(o.here);
  const target = safeReturnPath(o.next) ?? (onSignIn ? "/welcome" : o.here);
  return target === o.here ? null : target;
}

/**
 * Whether the browser holds a Smashy login ("sb-…-auth-token", or its pieces ".0", ".1"). Not the
 * "…-auth-token-code-verifier" note that starting a sign-in leaves: that one is there before anyone is in.
 */
export function hasLogin(cookie: string): boolean {
  return /(?:^|;\s*)sb-[^=;]*-auth-token(?:\.\d+)?=/.test(cookie);
}

function readOpened(): { next: string } | null {
  try {
    const raw = window.sessionStorage.getItem(OPENED_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { next?: unknown; at?: unknown };
    if (typeof v.at !== "number" || Date.now() - v.at > OPENED_MAX_AGE_MS) return null;
    return { next: typeof v.next === "string" ? v.next : "" };
  } catch {
    return null;
  }
}

/**
 * Opens Discord or Google sign-in in a new tab, straight from the click (anything later and browsers
 * block it as a pop-up). False when this device keeps the same-tab way or the tab was blocked: the
 * caller then lets the form go ahead as before.
 */
export function openSignInTab(provider: SignInProvider, next: string): boolean {
  let tab: Window | null = null;
  try {
    const inApp = Boolean((window as Window & { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.().match(/^(ios|android)$/));
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    if (typeof BroadcastChannel === "undefined" || !wantsNewTab({ inApp, mouse, installed })) return false;
    tab = window.open("", "_blank");
    if (!tab) return false;
    // Discord's and Google's pages get no handle on this tab.
    tab.opener = null;
    tab.location.href = startPath(provider, next);
  } catch {
    if (!tab) return false;
    try {
      tab.close();
    } catch {}
    return false;
  }
  try {
    window.sessionStorage.setItem(OPENED_KEY, JSON.stringify({ next, at: Date.now() }));
  } catch {}
  window.dispatchEvent(new Event(SIGNIN_TAB_EVENT));
  return true;
}

/**
 * On coming back to a tab that opened a sign-in tab: a login that wasn't there when they left it came from that tab
 * ("finish"). One that was there came another way, such as the email code typed here ("forget" the opened tab):
 * moving on then would throw away the page they're on, and what they're typing in it.
 */
export function onComingBack(o: { before: boolean; now: boolean }): "finish" | "forget" | "wait" {
  if (!o.now) return "wait";
  return o.before ? "forget" : "finish";
}

/**
 * In the tab that opened a sign-in tab: wait for it to finish, then answer it and move on, signed in.
 * Only a tab that opened one reacts (it's remembered for the tab, so it survives moving between pages).
 */
export function listenForSignIn(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(SIGNIN_CHANNEL);
  const forget = () => {
    try {
      window.sessionStorage.removeItem(OPENED_KEY);
    } catch {}
  };
  const finish = (needsSetup: boolean) => {
    const opened = readOpened();
    if (!opened) return false;
    forget();
    const target = afterSignInTarget({ needsSetup, next: opened.next, here: `${window.location.pathname}${window.location.search}` });
    if (target === null) window.location.reload();
    else window.location.assign(target);
    return true;
  };
  channel.onmessage = (e: MessageEvent<SignInTabMessage>) => {
    if (e.data?.type !== "done" || !readOpened()) return;
    channel.postMessage({ type: "ack" } satisfies SignInTabMessage);
    finish(e.data.needsSetup === true);
  };
  // A sleeping tab can miss the message: on coming back to it, a login that wasn't there before is enough.
  let before = hasLogin(document.cookie);
  const onVisibility = () => {
    const now = hasLogin(document.cookie);
    if (document.visibilityState !== "visible") {
      before = now;
      return;
    }
    const what = onComingBack({ before, now });
    if (what === "finish") finish(false);
    else if (what === "forget") forget();
  };
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    channel.close();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
