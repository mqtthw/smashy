// The way out of an Arcade game, at the top of each game's page (round 1018; before, a small grey "← Arcade" link that a
// tester on Android missed, going back through the tab bar instead). Quiet since the visual overhaul, but still a thumb's size and in the page's own white, back to the
// list of games. The Arcade and the Feed keep their place when you come back (components/ScrollMemory.tsx).
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { T } from "@/lib/i18n/client";

export default function ArcadeExit() {
  return (
    <Link href="/arcade" className="arcade-exit">
      <span aria-hidden="true"><Icon name="chevronLeft" /></span>
      <T k="history.arcade.exit" />
    </Link>
  );
}
