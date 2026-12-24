// The parry trainer (round 1381), the Arcade's first Ultimate trainer: let go of shield just before the hit. The rule,
// the window and the fighters come from Ultimate's own files. Played entirely in the browser; the page itself is fixed
// and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import Parry from "@/components/arcade/Parry";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.parry"), "A free Super Smash Bros. Ultimate parry trainer in your browser: hold shield and let go just before the hit. The parry window and the fighters come from the game's own files.", "parry");
}

export default function ParryPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.parry} />
      <Parry />
    </section>
  );
}
