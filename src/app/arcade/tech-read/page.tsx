// Read the tech (round 1385): an Ultimate fighter lands and techs in place, rolls either way or misses; name it as fast
// as you can. The fighters' animations come from Ultimate's own files. Played entirely in the browser; the page itself
// is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import UltTech from "@/components/arcade/UltTech";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.tech-read"), "A free Super Smash Bros. Ultimate reaction trainer in your browser: a fighter lands and techs in place, rolls or misses. Name it as fast as you can. The animations come from the game's own files.", "tech-read");
}

export default function TechReadPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.techread} />
      <UltTech mode="read" />
    </section>
  );
}
