"use client";
// The "Character pages" button on the guest home (round 654, Matthew: "randomly rotate through character
// icons"): a stock icon that changes to a random character every couple of seconds. The page sends the
// list of icon paths; the first one is drawn on the server so nothing jumps when the page loads. People
// who ask their device for less motion get the first icon, standing still.
//
// Round 1565: each page load rotates through a few of the icons, not all of them, and only while the icon can be
// seen. Every new icon is a download (a billed request): with six of these on a guest's home page (two of them hidden
// on a phone, and the phones' bar hidden on wide screens) a one-minute visit fetched about 170 icons, several times
// the rest of the page. Which few is picked at random per visit, so over time people still see every character.
import { useEffect, useRef, useState } from "react";

const EVERY_MS = 1800;
/** How many icons one visit rotates through (the first, drawn by the server, and this many minus one more). */
const POOL = 5;
// One pick per list for the whole visit, shared by every icon showing that list and kept from page to page.
const pools = new Map<string, number[]>();
function poolFor(icons: string[]): number[] {
  const key = `${icons[0]}|${icons.length}`;
  let pool = pools.get(key);
  if (!pool) {
    const rest = icons.map((_, i) => i).slice(1);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    pool = [0, ...rest.slice(0, POOL - 1)];
    pools.set(key, pool);
  }
  return pool;
}

export default function RotatingCharacterIcon({ icons, size = 20 }: { icons: string[]; size?: number }) {
  const [i, setI] = useState(0);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (icons.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pool = poolFor(icons);
    const timer = window.setInterval(() => {
      // Not while it's hidden (a phone-only bar on a wide screen, a background tab): nobody sees the change.
      if (document.hidden || !img.current || img.current.offsetParent === null) return;
      setI((now) => {
        const others = pool.filter((p) => p !== now); // never the same one twice in a row
        return others[Math.floor(Math.random() * others.length)] ?? now;
      });
    }, EVERY_MS);
    return () => window.clearInterval(timer);
    // The list itself is fixed per place it's used; its first icon and length say which list it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [icons[0], icons.length]);
  if (!icons.length) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={img} key={icons[i]} src={icons[i]} alt="" aria-hidden="true" width={size} height={size} className="shrink-0" style={{ width: size, height: size }} />
  );
}
