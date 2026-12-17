"use client";
// The game on the guests' front page (round 1552, Matthew: opened as a newcomer, Smashy "seems useless": the first
// screen was a list of links to other pages, with nothing to do on it). React! plays right here: the card is the
// game's banner with one Play button, and pressing it loads the game in its place (the game's code only then, so the
// front page stays light). React! because it needs no Smash knowledge: press when the character moves.
import dynamic from "next/dynamic";
import IntentLink from "@/components/ui/IntentLink";
import { useState, type CSSProperties } from "react";
import GamePhoto from "@/components/arcade/GamePhoto";
import { useT } from "@/lib/i18n/client";

const ReactionTest = dynamic(() => import("@/components/arcade/ReactionTest"), { ssr: false, loading: () => <div className="card w-full" style={{ aspectRatio: "480 / 300" }} /> });

/** React!'s colour (GAME_LOOK.react in ArcadeArt.tsx, which isn't imported here: it brings every game's picture with it). */
const COLOR = "#7dff9a";

export default function HomePlay() {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  return (
    <div className="flex flex-col gap-2" style={{ "--tile": COLOR } as CSSProperties}>
      {playing ? (
        <ReactionTest autoStart />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="arcade-banner home-play items-start text-left">
          <span className="arcade-banner-art"><GamePhoto name="react" fallback={null} /></span>
          <span className="arcade-banner-title">{t("history.arcade.react.title")}</span>
          <span className="arcade-banner-line">{t("history.arcade.react.line")}</span>
          <span className="arcade-promo-btn arcade-start-play relative z-[1] mt-2">{t("history.arcade.card.play")} →</span>
        </button>
      )}
      {/* Round 1566: preloads on touch. Preloading the Arcade as soon as this showed cost every home visit 14 requests
          (the page's data, five scripts and six pictures). */}
      <IntentLink href="/arcade" className="link self-start text-sm font-semibold">{t("ui.guest.play.more")} →</IntentLink>
    </div>
  );
}
