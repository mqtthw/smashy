// Who won the exchange? (round 1148, docs/arcade-games-plan.md): neutral from real tournament games on Lunar Melee,
// stopped just before a hit; pick who lands it. Played entirely in the browser; the page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import WhoWonExchange from "@/components/arcade/WhoWonExchange";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.exchange.title"), "A free Super Smash Bros. Melee game: neutral from real tournament replays stops just before a hit. Who won the exchange?", "exchange");
}

export default function ExchangePage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.exchange} />
      <WhoWonExchange />
    </section>
  );
}
