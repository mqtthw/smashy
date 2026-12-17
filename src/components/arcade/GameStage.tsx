"use client";
// The stage an Arcade game is played on (round 1523, Matthew: "We want the user experience for the games on mobile to
// be pristine ... fully immersed without clutter from text or the UI, so a fullscreen toggle may be necessary"): the
// score bar, the picture and the game's own buttons. Full screen, it fills the whole window above the site's bars,
// keeps only the score bar (with a button to leave) and drops the notes and settings around the game. Where the
// browser allows it (Android, computers) the browser's own bars go too; iPhone Safari keeps its own. On a touch
// screen it goes full screen by itself when a game starts, until the player leaves it with the button once (kept in
// this browser); the button turns it back on.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";

const KEY = "arcade-full";
export const LAST = "arcade.last";

function browserFull(on: boolean) {
  try {
    if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  } catch {
    // no Fullscreen API (iPhone Safari): the stage still fills the page
  }
}

export default function GameStage({ bar, children, ratio, playing = true, pads = false, style, className = "" }: { bar: ReactNode; children: ReactNode; ratio: number; playing?: boolean; pads?: boolean; style?: CSSProperties; className?: string }) {
  const t = useT();
  const [full, setFull] = useState(false);
  const was = useRef(false);
  const enter = useCallback(() => {
    setFull(true);
    browserFull(true);
  }, []);
  const leave = useCallback(() => {
    setFull(false);
    browserFull(false);
  }, []);
  // A game starting on a touch screen takes the whole screen (the press on Play is what lets the browser do it). The
  // game is also kept as the last one played, for the Arcade's "Back to" button (round 1535).
  useEffect(() => {
    // (Only on the game's own page: React! also plays on the front page since round 1552, which isn't a game to go back to.)
    if (playing && !was.current && location.pathname.startsWith("/arcade")) {
      try {
        localStorage.setItem(LAST, JSON.stringify({ href: location.pathname + location.search, title: document.title.split(" · ")[0] }));
      } catch {
        // storage full or blocked: no button, nothing else lost
      }
    }
    if (playing && !was.current && matchMedia("(pointer: coarse)").matches && localStorage.getItem(KEY) !== "0") enter();
    was.current = playing;
  }, [playing, enter]);
  // Turning a phone sideways during a game fills the screen too, as phone games do (round 1536), even after the
  // player left full screen: the page around the game has no room sideways. Only the stage; the browser's own bars
  // need a tap to go, so they stay until the next Play.
  useEffect(() => {
    if (!playing) return;
    const side = matchMedia("(orientation: landscape) and (max-height: 540px) and (pointer: coarse)");
    const turn = () => side.matches && setFull(true);
    side.addEventListener("change", turn);
    return () => side.removeEventListener("change", turn);
  }, [playing]);
  // The browser's own way out (Android's back, Esc on a computer) leaves the stage too; leaving the game leaves both.
  useEffect(() => {
    const out = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener("fullscreenchange", out);
    return () => {
      document.removeEventListener("fullscreenchange", out);
      browserFull(false);
    };
  }, []);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && leave();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [full, leave]);
  const toggle = () => {
    localStorage.setItem(KEY, full ? "0" : "1");
    if (full) leave();
    else enter();
  };
  return (
    <div className={`arcade-stage ${className}`} data-full={full || undefined} data-pads={pads || undefined} style={{ ...style, "--stage-ratio": ratio } as CSSProperties}>
      <div className="arcade-stage-bar">
        {bar}
        <button type="button" className="arcade-stage-toggle" onClick={toggle} aria-pressed={full} aria-label={t(full ? "history.arcade.full.exit" : "history.arcade.full.enter")} title={t(full ? "history.arcade.full.exit" : "history.arcade.full.enter")}>
          {full ? (
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg>
          )}
        </button>
      </div>
      {children}
    </div>
  );
}

/**
 * A game's settings (round 1534: the switches a phone showed for a whole screen before the game). On a phone they fold
 * behind one Options button; on a bigger screen they're always out.
 */
export function GameOptions({ children }: { children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="game-options" data-open={open || undefined}>
      <button type="button" className="arcade-pick game-options-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
        {t("history.arcade.options")}
        <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      <div className="game-options-body">{children}</div>
    </div>
  );
}
