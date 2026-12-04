// Stage quiz (round 1163, docs/arcade-games-plan.md game 8): name the stage from a slice of it, which platform is higher,
// which stage is wider; every answer read from the game. Played entirely in the browser; the page reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import StageQuiz from "@/components/arcade/StageQuiz";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.stage.title"), "A free Super Smash Bros. Melee stage quiz: name the stage from a slice of it, and know its platforms and ledges, all read from the game.", "stage");
}

export default function StagePage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.stage} />
      <StageQuiz />
    </section>
  );
}
