// Who's playing? (Name the player, round 1154, docs/arcade-games-plan.md): a few seconds of a top player's real Slippi
// game from Lunar Melee, names hidden; pick who it is. Played entirely in the browser; the page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import NameThePlayer from "@/components/arcade/NameThePlayer";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.name.title"), "A free Super Smash Bros. Melee game: top players' real Slippi games with the names hidden. Who's playing?", "name");
}

export default function NamePage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.name} />
      <NameThePlayer />
    </section>
  );
}
