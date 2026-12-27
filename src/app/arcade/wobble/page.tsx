// Wobble, the wobbling rhythm game (round 1663; components/arcade/Wobble.tsx, lib/wobble.ts). Played entirely in the browser; the
// page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import Wobble from "@/components/arcade/Wobble";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.wobble"), "A free rhythm game for Super Smash Bros. Melee players: keep the Ice Climbers' wobble going at 200 presses a minute, with the game's own timing.", "wobble");
}

export default function WobblePage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.wobble} />
      <Wobble />
    </section>
  );
}
