// Which is safer on shield? (round 968), an Ultimate knowledge quiz. Played entirely in the browser; the page reads nothing.
import ArcadeExit from "@/components/arcade/ArcadeExit";
import type { Metadata } from "next";
import FrameQuiz from "@/components/arcade/FrameQuiz";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("history.arcade.fq.shield.title"), description: "A free Super Smash Bros. Ultimate quiz: two moves hit a shield. Which leaves its user less behind? Ten questions from the frame data." };
}

export default function Page() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <FrameQuiz kind="shield" />
    </section>
  );
}
