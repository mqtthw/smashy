// The short hop trainer (round 1380): press and let go before the jump squat ends. The rule and the numbers are read
// from the game. Played entirely in the browser; the page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import ShortHop from "@/components/arcade/ShortHop";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.short-hop"), "A free Super Smash Bros. Melee short hop trainer in your browser: let go of jump before the jump squat ends. Each character's own jump squat, from the game.", "short-hop");
}

export default function ShortHopPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.shorthop} />
      <ShortHop />
    </section>
  );
}
