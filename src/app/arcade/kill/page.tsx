// One of the Arcade's Melee knowledge quizzes (round 955). Played entirely in the browser; the page reads nothing.
import ArcadeExit from "@/components/arcade/ArcadeExit";
import type { Metadata } from "next";
import FrameQuiz from "@/components/arcade/FrameQuiz";
import { getT } from "@/lib/i18n/server";
import { cardMeta } from "@/lib/siteMeta";

export async function generateMetadata(): Promise<Metadata> {
  // Its card is the picture a link to it shows (round 1106).
  return cardMeta((await getT())("history.arcade.seo.kill"), "A free Super Smash Bros. Melee, Project+ and Ultimate quiz: a move, a percent and a stage. Does it kill? Then watch the launch flown with the game's knockback maths.", "kill");
}

export default function Page() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <FrameQuiz kind="kill" />
    </section>
  );
}
