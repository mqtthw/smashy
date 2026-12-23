"use client";
// "← All events" on an event's page (round 1625): goes back to the region someone picked on Events. The plain link
// opened their own region again, so looking through another state's events meant picking that state after every one.
// The region is kept for this tab only.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { T } from "@/lib/i18n/client";

const KEY = "smashy.events.picked-region";
const noSubscribe = () => () => {};

/** Remember the region in the page's address (or forget it, when Events is showing the person's own). */
export function rememberPickedRegion() {
  try {
    const region = new URLSearchParams(window.location.search).get("region");
    if (region) window.sessionStorage.setItem(KEY, region);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // storage blocked: the link opens Events as before
  }
}

function read(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export default function AllEventsLink() {
  const region = useSyncExternalStore(noSubscribe, read, () => null);
  return (
    <Link href={region ? `/events?region=${encodeURIComponent(region)}` : "/events"} className="block px-4 pt-4 pb-2 text-sm text-muted hover:text-foreground">
      <Icon name="arrowLeft" /> <T k="browse.allEvents" />
    </Link>
  );
}
