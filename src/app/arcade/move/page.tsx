// One of the Arcade's Melee knowledge quizzes (round 955). Played entirely in the browser; the page reads nothing.
import ArcadeExit from "@/components/arcade/ArcadeExit";
import type { Metadata } from "next";
import FrameQuiz from "@/components/arcade/FrameQuiz";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("history.arcade.fq.move.title"), description: "A free Super Smash Bros. Melee and Ultimate quiz: a move shown as its frames (startup, active, recovery). Which move is it?" };
}

export default function Page() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <FrameQuiz kind="move" />
    </section>
  );
}
