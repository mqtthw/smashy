// Read the getup (round 1387): an Ultimate fighter on the floor gets up in place, rolls either way or attacks; name it as
// fast as you can. The animations come from Ultimate's own files. Played entirely in the browser; the page itself is
// fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import FloorRead from "@/components/arcade/FloorRead";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.getup"), "A free Super Smash Bros. Ultimate reaction trainer in your browser: a fighter on the floor gets up in place, rolls or attacks. Name it as fast as you can. The animations come from the game's own files.", "getup");
}

export default function GetupPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.getup} />
      <FloorRead mode="getup" />
    </section>
  );
}
