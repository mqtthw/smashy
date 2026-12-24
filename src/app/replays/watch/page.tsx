// Watch a Slippi replay (round 1040): one replay played back in the browser, every character drawn from the game in
// every move. Nothing is uploaded. Under it, Lunar Melee's archive to pick a game from (round 1127). The stats for many replays are on /replays.
import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import LunarBrowser from "@/components/slippi/LunarBrowser";
import ReplayPlayer from "@/components/slippi/ReplayPlayer";
import { cardMeta } from "@/lib/siteMeta";
import { T } from "@/lib/i18n/client";

// A frame of a real replay is the picture a link to it shows (round 1106).
export const metadata: Metadata = cardMeta("Watch a Slippi replay in your browser", "Drop in a Slippi replay and watch it in your browser: every Melee character in every move, on the real stage, frame by frame.", "replay");

export default function WatchReplayPage() {
  return (
    <article className="flex flex-col gap-4 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold"><T k="play.watch.title" /></h1>
        <p className="text-sm text-muted"><T k="play.watch.subtitle" /></p>
        <Link href="/replays" className="text-sm font-semibold underline"><T k="play.watch.toStats" /> <Icon name="arrowRight" /></Link>
      </header>
      <ReplayPlayer />
      {/* Round 1127: Lunar Melee's tournaments and players, to pick a game to watch without leaving the page. */}
      <Suspense fallback={null}>
        <LunarBrowser />
      </Suspense>
    </article>
  );
}
