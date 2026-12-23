"use client";
// The stage an Arcade game is played on (round 1523, Matthew: "We want the user experience for the games on mobile to
// be pristine ... fully immersed without clutter from text or the UI, so a fullscreen toggle may be necessary"): the
// score bar, the picture and the game's own buttons. Full screen, it fills the whole window above the site's bars,
// keeps only the score bar (with a button to leave) and drops the notes and settings around the game. Where the
// browser allows it (Android, computers) the browser's own bars go too; iPhone Safari keeps its own. On a touch
// screen it goes full screen by itself when a game starts, until the player leaves it with the button once (kept in
// this browser); the button turns it back on.
import Icon from "@/components/ui/Icon";
import "./gameStage.css";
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
  const stage = useRef<HTMLDivElement>(null);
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
  // Full screen covers the page, so the page behind is out of reach too (round 1625): Tab and a screen reader's swipes
  // went on into links nobody could see. Notices (anything read out as it changes) stay on.
  useEffect(() => {
    if (!full) return;
    const off: HTMLElement[] = [];
    for (let el: HTMLElement | null = stage.current; el && el !== document.body; el = el.parentElement) {
      for (const other of el.parentElement?.children ?? []) {
        if (other === el || !(other instanceof HTMLElement) || other.inert || /^(SCRIPT|STYLE|NEXT)/.test(other.tagName)) continue;
        if (other.matches("[aria-live], [role=status], [role=alert]") || other.querySelector("[aria-live], [role=alert]")) continue;
        other.inert = true;
        off.push(other);
      }
    }
    return () => {
      for (const el of off) el.inert = false;
    };
  }, [full]);
  const toggle = () => {
    localStorage.setItem(KEY, full ? "0" : "1");
    if (full) leave();
    else enter();
  };
  return (
    <div ref={stage} className={`arcade-stage ${className}`} data-full={full || undefined} data-pads={pads || undefined} style={{ ...style, "--stage-ratio": ratio } as CSSProperties}>
      <div className="arcade-stage-bar">
        {bar}
        <button type="button" className="arcade-stage-toggle" onClick={toggle} aria-label={t(full ? "history.arcade.full.exit" : "history.arcade.full.enter")} title={t(full ? "history.arcade.full.exit" : "history.arcade.full.enter")}>
          {full ? (
            <Icon name="close" className="text-lg" />
          ) : (
            <Icon name="expand" className="text-lg" />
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
        <Icon name="settings" />
        {t("history.arcade.options")}
        <span aria-hidden="true">{open ? <Icon name="chevronUp" /> : <Icon name="chevronDown" />}</span>
      </button>
      <div className="game-options-body">{children}</div>
    </div>
  );
}
