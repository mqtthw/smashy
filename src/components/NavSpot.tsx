"use client";
// A post's address (/post/…) doesn't say whether it's a feed post or a Discuss thread, but the menu lights the part of
// the site it belongs to. The page draws <NavSpot section="discuss" />, and the menu reads it with useNavSpot().
import { useLayoutEffect, useSyncExternalStore } from "react";
import type { NavSection } from "@/lib/navActive";

let spot: NavSection | null = null;
const listeners = new Set<() => void>();
function set(next: NavSection | null) {
  if (spot === next) return;
  spot = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export default function NavSpot({ section }: { section: NavSection }) {
  // Cleared when the page is left (Next keeps left pages hidden, and stops their effects).
  useLayoutEffect(() => {
    set(section);
    return () => set(null);
  }, [section]);
  return null;
}

export function useNavSpot(): NavSection | null {
  return useSyncExternalStore(subscribe, () => spot, () => null);
}
