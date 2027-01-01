"use client";
// A link can open a trainer with a character chosen (?as=fox, round 1696). The choice is made once per link, so a
// player who then picks another keeps it, also after leaving the page and coming back (Next keeps the page).
import { useEffect, useRef } from "react";

export function useLinkPick(cast: readonly string[], pick: (who: string) => void) {
  const taken = useRef<string | null>(null);
  useEffect(() => {
    const { search } = window.location;
    if (taken.current === search) return;
    taken.current = search;
    const who = new URLSearchParams(search).get("as");
    if (who && cast.includes(who)) pick(who);
  }, [cast, pick]);
}
