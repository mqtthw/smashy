"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { embedUrl, platformName, type ReelPlatform } from "@/lib/reelLinks";
import { useT } from "@/lib/i18n/client";
import NewTab from "@/components/ui/NewTab";
import { usePageShown } from "@/lib/usePageShown";

const noop = () => () => {};

/** The player's box: wide for Twitch clips, tall for YouTube Shorts (sized to leave room for the title and buttons). */
export function clipFrameClass(platform: ReelPlatform) {
  return platform === "youtube" ? "mx-auto aspect-[9/16] h-[60dvh] max-w-full" : "aspect-video w-full";
}

/** YouTube's rules: say that YouTube plays the video, and link its terms and Google's privacy policy. */
export function YouTubeNotice() {
  const t = useT();
  return (
    <p className="text-meta text-muted">
      {t("media.reels.playedByYouTube")}{" "}
      <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="link">{t("media.reels.ytTerms")}<NewTab /></a> ·{" "}
      <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="link">{t("media.reels.googlePrivacy")}<NewTab /></a>
    </p>
  );
}

/** The clip's player (Twitch needs this site's hostname as "parent", known only in the browser). */
export default function ClipEmbed({ clipId, platform, title, autoplay = false }: { clipId: string; platform: ReelPlatform; title: string; autoplay?: boolean }) {
  const hostname = useSyncExternalStore(noop, () => window.location.hostname, () => null);
  const t = useT();
  const shown = usePageShown(); // the player goes away while its page is hidden, so its sound stops
  const src = hostname ? embedUrl({ clipId, platform }, hostname, autoplay) : "";
  // A frame is white until the player inside it has drawn: on a phone a bright box flashed on the dark page for a
  // second or two (round 1024). It stays see-through over the black box until it has loaded.
  const [loaded, setLoaded] = useState("");
  // Shown after 4 seconds whatever happens, so a player that never says it has loaded can't stay invisible.
  useEffect(() => {
    if (!src) return;
    const id = setTimeout(() => setLoaded(src), 4000);
    return () => clearTimeout(id);
  }, [src]);
  return (
    <div className={`overflow-hidden rounded-xl bg-black ${clipFrameClass(platform)}`}>
      {shown && hostname && (
        <iframe
          src={src}
          onLoad={() => setLoaded(src)}
          style={{ opacity: loaded === src ? 1 : 0, transition: "opacity 0.15s" }}
          title={title || t("media.reels.frameTitle", { platform: platformName(platform) })}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          className="h-full w-full"
        />
      )}
    </div>
  );
}
