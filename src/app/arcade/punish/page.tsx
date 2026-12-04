// Call the punish (round 1147, docs/arcade-games-plan.md): real tournament games from Lunar Melee, stopped after an
// opening hit; pick the next one. Played entirely in the browser; the page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import CallThePunish from "@/components/arcade/CallThePunish";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.punish.title"), "A free Super Smash Bros. Melee game: real tournament replays stop after an opening hit. Call the punish: which move came next?", "punish");
}

export default function PunishPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.punish} />
      <CallThePunish />
    </section>
  );
}
