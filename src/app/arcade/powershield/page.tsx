// The power shield trainer (round 1663; components/arcade/Powershield.tsx, lib/powershield.ts). Played entirely in the browser; the
// page itself is fixed and reads nothing.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { ArcadeBanner, GAME_LOOK } from "@/components/arcade/ArcadeArt";
import ArcadeExit from "@/components/arcade/ArcadeExit";
import Powershield from "@/components/arcade/Powershield";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.seo.powershield"), "A free power shield trainer for Super Smash Bros. Melee in your browser: reflect lasers in the shield's first two frames, or power shield attacks in the first four, matched to your own screen's delay.", "powershield");
}

export default function PowershieldPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <ArcadeBanner look={GAME_LOOK.powershield} />
      <Powershield />
    </section>
  );
}
