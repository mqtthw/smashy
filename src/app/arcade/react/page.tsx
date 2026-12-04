// React! (round 1160, docs/arcade-games-plan.md game 4): a real Melee move starts at a random moment; press before it
// hits. Only moves slow enough to react to. Played entirely in the browser; the page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import ReactionTest from "@/components/arcade/ReactionTest";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.react.title"), "A free Super Smash Bros. Melee reaction test: real moves from the game, only the ones you can react to. Press before it hits.", "react");
}

export default function ReactPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.react} />
      <ReactionTest />
    </section>
  );
}
