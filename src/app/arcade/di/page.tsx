// The Arcade's Melee trainers (round 950). Played entirely in the browser; the page itself is fixed and reads nothing.
import ArcadeExit from "@/components/arcade/ArcadeExit";
import type { Metadata } from "next";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import DiSurvival from "@/components/arcade/DiSurvival";
import { getT } from "@/lib/i18n/server";
import { cardMeta } from "@/lib/siteMeta";

export async function generateMetadata(): Promise<Metadata> {
  // Its card is the picture a link to it shows (round 1106).
  return cardMeta((await getT())("history.arcade.di.title"), "A free browser trainer for directional influence in Super Smash Bros. Melee: hold a direction to bend the launch and survive hits that kill, flown with the game's real knockback maths.", "di");
}

export default function Page() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.di} />
      <DiSurvival />
    </section>
  );
}
