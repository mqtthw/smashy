"use client";
// The daily games' clip after the answer (round 1177, lib/finalsVideo.ts has the rules): the major's real grand
// finals on YouTube, started near its end. Only drawn once the puzzle is over: the player shows the video's title.
// It plays by itself only right after the answer (`play`); on a later visit it waits for the visitor's press of play.
// Either way it jumps to the end once it is playing: only then does the player know the video's true length (before
// that it gives a rounder figure that was 57 seconds too long on the video this was tried with).
// Guess the player uses it too (round 1178), with its own heading and note.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { YOUTUBE_ORIGIN, durationFrom, embedSrc, finalMoments, listenMessage, playMessage, playingIn, seekMessage, type FinalsVideo as Video } from "@/lib/finalsVideo";
import { useT } from "@/lib/i18n/client";

const never = () => () => {};

export default function FinalsVideo({ video, play, title, note }: { video: Video; play: boolean; title?: string; note?: string }) {
  const t = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  // The player is told which site may message it, so its address is only known in the browser.
  const origin = useSyncExternalStore(never, () => window.location.origin, () => null);
  useEffect(() => {
    if (!origin) return;
    let sought = false;
    let length: number | null = null;
    let asked = false;
    const say = (message: string) => frame.current?.contentWindow?.postMessage(message, YOUTUBE_ORIGIN);
    // The player answers "listening" with what it knows, the video's length among it; then it is sent to the end.
    const hear = (e: MessageEvent) => {
      if (sought || e.origin !== YOUTUBE_ORIGIN || e.source !== frame.current?.contentWindow) return;
      length = durationFrom(e.data) ?? length;
      // Under reduced motion it waits for a press of Play (round 1625).
      if (play && !asked && length !== null && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        asked = true;
        say(playMessage());
      }
      if (length === null || !playingIn(e.data)) return;
      sought = true;
      const from = finalMoments(length, video.at);
      if (from > video.at) say(seekMessage(from));
    };
    window.addEventListener("message", hear);
    const el = frame.current;
    const listen = () => say(listenMessage());
    el?.addEventListener("load", listen);
    listen();
    return () => {
      window.removeEventListener("message", hear);
      el?.removeEventListener("load", listen);
    };
    // Whether to play is decided when the player first answers; a later change mustn't start it over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, video]);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-bold">{title ?? t("history.arcade.major.videoTitle")}</h3>
      <div className="relative aspect-video w-full overflow-hidden rounded bg-black">
        {origin && (
          <iframe
            ref={frame}
            src={embedSrc(video, origin)}
            title={title ?? t("history.arcade.major.videoTitle")}
            className="absolute inset-0 h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}
      </div>
      <p className="text-meta text-muted">
        {note ?? t("history.arcade.major.videoNote")}{" "}
        <a href={video.liquipedia} target="_blank" rel="noopener noreferrer" className="link">{t("history.arcade.major.videoCredit")}</a>
      </p>
    </div>
  );
}
