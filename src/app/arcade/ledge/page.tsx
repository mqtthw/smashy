// Read the ledge (round 1386): an Ultimate fighter on the ledge gets up, rolls, attacks, jumps or lets go; name it as
// fast as you can. The fighters' animations and the jump's numbers come from Ultimate's own files. Played entirely in
// the browser; the page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import LedgeRead from "@/components/arcade/LedgeRead";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.ledge"), "A free Super Smash Bros. Ultimate ledge trainer in your browser: a fighter on the ledge gets up, rolls, attacks, jumps or lets go. Name it as fast as you can. The animations come from the game's own files.", "ledge");
}

export default function LedgePage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.ledge} />
      <LedgeRead />
    </section>
  );
}
