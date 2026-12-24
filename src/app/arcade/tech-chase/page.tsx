// The tech-chase trainer: the Arcade's reflex game (round 946). Played entirely in the browser; the page
// itself is fixed and reads nothing.
import ArcadeExit from "@/components/arcade/ArcadeExit";
import type { Metadata } from "next";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import TechChase from "@/components/arcade/TechChase";
import { getT } from "@/lib/i18n/server";
import { cardMeta } from "@/lib/siteMeta";

export async function generateMetadata(): Promise<Metadata> {
  // Its card is the picture a link to it shows (round 1106).
  return cardMeta((await getT())("history.arcade.seo.tech-chase"), "A free browser reaction game inspired by Super Smash Bros. Melee's tech chase: read how they get up, chase with A and D, grab with Space.", "tech-chase");
}

export default function TechChasePage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.tech} />
      <TechChase />
    </section>
  );
}
