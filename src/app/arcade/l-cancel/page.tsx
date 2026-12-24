// The L-cancel trainer (round 1371): a character falls doing an aerial; press just before they land. The rule and the
// numbers are read from the game. Played entirely in the browser; the page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import LCancel from "@/components/arcade/LCancel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.l-cancel"), "A free Super Smash Bros. Melee L-cancel trainer in your browser: real aerials fall at each character's own speed. Press in the seven frames before landing.", "l-cancel");
}

export default function LCancelPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.lcancel} />
      <LCancel />
    </section>
  );
}
