// The Ultimate tech trainer (round 1385): press shield just before a tumbling fighter hits the floor. The window, the
// fall speeds and the fighters come from Ultimate's own files. Played entirely in the browser; the page itself is fixed
// and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import UltTech from "@/components/arcade/UltTech";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.tech"), "A free Super Smash Bros. Ultimate tech trainer in your browser: press shield just before you hit the floor. The tech window and the fighters come from the game's own files.", "tech");
}

export default function TechPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.utech} />
      <UltTech mode="tech" />
    </section>
  );
}
