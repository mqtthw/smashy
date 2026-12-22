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
    <p className="mx-3 mt-3 flex flex-wrap items-center gap-2">
      <Link href={isLadderGame(game) ? `/ladder?game=${game}` : "/ladder"} className="btn btn-sm btn-outline">
        <T k="play.ranked.smashyLadder" /> →
      </Link>
      <Hint><T k="play.ladder.intro" /></Hint>
      {/* Smashy's own free online brackets (round 1615). */}
      <Link href="/online" className="btn btn-sm btn-outline"><T k="event.ours.title" /> →</Link>
    </p>
  );
}
