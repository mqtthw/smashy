import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { isLadderGame } from "@/lib/ladder";
import type { GameKey } from "@/lib/games";
import { T } from "@/lib/i18n/client";
import Hint from "@/components/ui/Hint";

/**
 * Play's link to Smashy's own ranked ladder: one slim line (round 505). It used to be a "Ranked online"
 * panel with the community's ladders (Slippi Ranked and others), a new-players line and a replays line;
 * Matthew found it unnecessary, so only the ladder link stays. Nothing for games without a ladder.
 */
export default function OnlineLadders({ game }: { game?: GameKey }) {
  if (game && !isLadderGame(game)) return null;
  return (
    // Round 1318: a button, with what the ladder is behind the "?" (it was a sentence).
    <div className="doors mx-4 mt-3">
      <span className="door-with-hint">
      <Link href={isLadderGame(game) ? `/ladder?game=${game}` : "/ladder"} className="door">
        <span className="door-mark"><Icon name="trophy" /></span>
        <T k="play.ranked.smashyLadder" /> <Icon name="arrowRight" />
      </Link>
      <Hint><T k="play.ladder.intro" /></Hint>
      </span>
      {/* Smashy's own free online brackets (round 1615). */}
      <Link href="/online" className="door"><span className="door-mark"><Icon name="gamepad" /></span> <T k="event.ours.title" /> <Icon name="arrowRight" /></Link>
    </div>
  );
}
