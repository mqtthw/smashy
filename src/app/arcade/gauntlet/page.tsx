// The Arcade's daily gauntlet (round 1362): five questions a day, one from each knowledge quiz, the same for
// everyone. Played entirely in the browser; the page reads nothing (the day comes from the browser's clock).
import ArcadeExit from "@/components/arcade/ArcadeExit";
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import FrameQuiz from "@/components/arcade/FrameQuiz";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.gauntlet.title"), "A free daily Super Smash Bros. quiz: five questions on Melee and Ultimate frame data, the same for everyone each day.", "gauntlet"); // round 1366: its own link picture
}

export default function Page() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <FrameQuiz kind="frames" gauntlet />
    </section>
  );
}
