// The way out of an Arcade game, at the top of each game's page (round 1018; before, a small grey "← Arcade" link that a
// tester on Android missed, going back through the tab bar instead). A real button, big enough for a thumb, back to the
// list of games. The Arcade and the Feed keep their place when you come back (components/ScrollMemory.tsx).
import Link from "next/link";
import { T } from "@/lib/i18n/client";

export default function ArcadeExit() {
  return (
    <Link href="/arcade" className="btn btn-md btn-outline self-start gap-1.5 rounded-full">
      <span aria-hidden="true">‹</span>
      <T k="history.arcade.exit" />
    </Link>
  );
}
