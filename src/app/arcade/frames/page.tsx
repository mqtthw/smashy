// One of the Arcade's Melee knowledge quizzes (round 955). Played entirely in the browser; the page reads nothing.
import ArcadeExit from "@/components/arcade/ArcadeExit";
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import FrameQuiz from "@/components/arcade/FrameQuiz";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.fq.frames.title"), "A free Super Smash Bros. Melee, Project+ and Ultimate quiz: two moves, which comes out sooner? Asked from the games' own frame data.", "frames"); // round 1366: its own link picture
}

export default function Page() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <FrameQuiz kind="frames" />
    </section>
  );
}
