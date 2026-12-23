"use client";
// The game on the guests' front page (round 1552, Matthew: opened as a newcomer, Smashy "seems useless": the first
// screen was a list of links to other pages, with nothing to do on it). React! plays right here: the card is the
// game's banner with one Play button, and pressing it loads the game in its place (the game's code only then, so the
// front page stays light). React! because it needs no Smash knowledge: press when the character moves.
import dynamic from "next/dynamic";
import IntentLink from "@/components/ui/IntentLink";
import { useState } from "react";
import GamePhoto from "@/components/arcade/GamePhoto";
import Icon from "@/components/ui/Icon";
import { useT } from "@/lib/i18n/client";

const ReactionTest = dynamic(() => import("@/components/arcade/ReactionTest"), { ssr: false, loading: () => <div className="card w-full" style={{ aspectRatio: "480 / 300" }} /> });

/** `lead`: the one line saying what Smashy is, under the card beside "More games". */
export default function HomePlay({ lead }: { lead?: string }) {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      {playing ? (
        <ReactionTest autoStart />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="play-hero">
          <span className="play-hero-art"><GamePhoto name="react" fallback={null} eager /></span>
          <span className="play-hero-text">
            <span className="play-hero-title">{t("history.arcade.react.title")}</span>
            <span className="play-hero-line">{t("history.arcade.react.line")}</span>
            <span className="btn btn-lg btn-primary btn-hero play-hero-btn">{t("history.arcade.card.play")}<Icon name="arrowRight" /></span>
          </span>
        </button>
      )}
      {/* Round 1566: preloads on touch. Preloading the Arcade as soon as this showed cost every home visit 14 requests
          (the page's data, five scripts and six pictures). */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        {lead && <p className="min-w-0 text-base leading-snug font-semibold">{lead}</p>}
        <IntentLink href="/arcade" className="link text-sm font-semibold max-md:py-2">{t("ui.guest.play.more")}</IntentLink>
      </div>
    </div>
  );
}
