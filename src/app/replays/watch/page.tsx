// Watch a Slippi replay (round 1040): one replay played back in the browser, every character drawn from the game in
// every move. Nothing is uploaded. The stats for many replays are on /replays.
import type { Metadata } from "next";
import Link from "next/link";
import ReplayPlayer from "@/components/slippi/ReplayPlayer";
import { pageMeta } from "@/lib/siteMeta";
import { T } from "@/lib/i18n/client";

export const metadata: Metadata = pageMeta("Watch a replay", "Drop in a Slippi replay and watch it in your browser: every Melee character in every move, on the real stage, frame by frame.");

export default function WatchReplayPage() {
  return (
    <article className="flex flex-col gap-4 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold"><T k="play.watch.title" /></h1>
        <p className="text-sm text-muted"><T k="play.watch.subtitle" /></p>
        <Link href="/replays" className="text-sm font-semibold underline"><T k="play.watch.toStats" /></Link>
      </header>
      <ReplayPlayer />
    </article>
  );
}
