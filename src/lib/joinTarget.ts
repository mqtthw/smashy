// The join window (components/accounts/JoinDialog.tsx, round 1107) takes over these link clicks.
import { safeReturnPath } from "@/lib/returnTo";

/** Which /signin link click to take over: plain left clicks on this site's /signin, from any other page. */
export function joinTarget(e: MouseEvent, here: Location): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return null;
  const url = new URL(a.href, here.href);
  if (url.origin !== here.origin || url.pathname !== "/signin" || here.pathname === "/signin") return null;
  if (url.searchParams.has("error")) return null; // the page explains what went wrong
  return safeReturnPath(url.searchParams.get("next") ?? `${here.pathname}${here.search}`) ?? "";
}

/** The one line that says why to join, matched to what the visitor was doing (round 1614). */
export function joinReason(next: string | null | undefined) {
  const path = (next ?? "").split(/[?#]/)[0];
  if (path === "/link/startgg") return "signin.why.claim";
  if (/^\/host\/[^/]+\/player\//.test(path)) return "signin.why.result"; // "that's me" on a walk-in's run (round 1686)
  if (path === "/host" || path.startsWith("/host/")) return "signin.why.host";
  if (/^\/players\/\d+$/.test(path)) return "signin.why.follow";
  if (path === "/replays") return "signin.why.replays";
  if (path === "/arcade" || path.startsWith("/arcade/")) return "signin.why.arcade";
  return "signin.intro";
}
