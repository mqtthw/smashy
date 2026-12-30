"use client";
// A client component so its label follows the visitor's language; server pages can still use it (plain-data props).
import { useState } from "react";
import { characterName, type Main } from "@/lib/characters";
import { GAMES } from "@/lib/games";
import { mainCode, stockIconUrl } from "@/lib/mainBadge";
import { useT } from "@/lib/i18n/client";

/**
 * A player's main, next to their name: their stock icon, or a small code badge when there's none (Project+)
 * or it didn't load (round 1683: an iPhone puts a blue question mark there, which reads as part of the name).
 * Hidden for viewers who turned main icons off (the "main-badge" class; see globals.css).
 */
export default function MainBadge({ main, size = "sm" }: { main: Main | null; size?: "sm" | "md" }) {
  const t = useT();
  const [failed, setFailed] = useState<string | null>(null);
  if (!main) return null;
  const label = t("people.mains", { character: characterName(main.game, main.character) ?? main.character, game: GAMES[main.game].short });
  const icon = stockIconUrl(main);
  const px = size === "md" ? 24 : 18;
  if (icon && icon !== failed) {
    // The ref is for an icon that failed before React took over the page: its error event is already gone.
    const check = (img: HTMLImageElement | null) => {
      if (img?.complete && !img.naturalWidth) setFailed(icon);
    };
    // eslint-disable-next-line @next/next/no-img-element
    return <img ref={check} onError={() => setFailed(icon)} src={icon} alt={label} title={label} width={px} height={px} className="main-badge inline-block shrink-0 align-middle" style={{ width: px, height: px }} />;
  }
  return (
    <span role="img" title={label} aria-label={label} data-game={main.game} className="main-badge game-badge inline-flex shrink-0 items-center align-middle font-mono text-[0.6875rem] font-bold leading-4">
      {mainCode(main)}
    </span>
  );
}
