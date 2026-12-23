"use client";
// A card's picture painted from the game (round 1170, Matthew's goal: "make quality thumbnail cards for every game using
// relevant in game visuals"): a scene of each game's own kind, the fighters posed on a real frame of a real move on the
// stage's own picture, with the game's hit sparks, effects, hitboxes or HUD (tools/melee-disc/build-arcade-cards.mjs
// writes public/outlines/melee/cards/<name>.webp). Disc-made, so not in the public copy: there, or if it doesn't load,
// the plain picture given as `fallback` shows. Fills the space it's in (the hub card, a start screen, a game's banner:
// `.arcade-photo` in globals.css and arcadeHub.css).
import { useState } from "react";

/** Raise when the pictures are painted again, so browsers fetch the new ones. */
const VERSION = 2;

/** `eager`: the picture is the first thing on the page (the guests' front page), so it loads at once and first. */
export default function GamePhoto({ name, fallback, eager = false }: { name: string; fallback: React.ReactNode; eager?: boolean }) {
  const [missing, setMissing] = useState(false);
  if (missing) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element -- a small local picture; the image optimizer would add a server call
  return <img src={`/outlines/melee/cards/${name}.webp?v=${VERSION}`} alt="" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" onError={() => setMissing(true)} className="arcade-photo" />;
}
