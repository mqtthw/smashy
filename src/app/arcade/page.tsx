// The Arcade: small games made from Smash history's saved results (Matthew, 2026-11-26: something to come
// back for, for people who care less about data). No sign-in, nothing saved on the server. Round 945: the
// tiles know this browser's record (today's puzzle, the streak), and the page points to the community's own
// Smash games too.
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { connection } from "next/server";
import { Suspense } from "react";
import ArcadeHub from "@/components/arcade/ArcadeHub";
import NewTab from "@/components/ui/NewTab";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { DAILY_GAMES, dayNumber, majorPuzzlePool, pickDaily } from "@/lib/arcade";
import { arcadeMajors } from "@/lib/arcadeData";
import { finalsDraft, finalsShown } from "@/lib/dailyFinals";
import { playersHidingStats } from "@/lib/playerStats";
import { unixNow } from "@/lib/format";
import { T } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.title"), "Free Super Smash Bros. games in your browser: daily puzzles, frame data and stage quizzes, and Melee trainers for DI, tech chasing, punishes and reactions.", "arcade"); // round 1366: its own link picture
}

async function Tiles() {
  await connection(); // today's puzzle number
  const day = dayNumber(unixNow() * 1000);
  // Round 1179: the Guess the major card shows each daily game's grand finalists (the names are in the puzzle's top 8
  // anyway), for players who don't hide their stats. One check for both games; without it the card keeps its picture.
  const majors = await arcadeMajors().catch(() => null);
  const drafts = await Promise.all(DAILY_GAMES.map(async (game) => {
    const pick = majors ? pickDaily(majorPuzzlePool(majors, game), day) : null;
    return pick ? finalsDraft(game, pick).catch(() => null) : null;
  }));
  const ids = drafts.flatMap((d) => d?.ids ?? []);
  const hidden = ids.length ? await playersHidingStats(ids).catch(() => null) : new Set<string>();
  const finals = Object.fromEntries(DAILY_GAMES.flatMap((game, i) => {
    const shown = finalsShown(drafts[i], hidden);
    return shown ? [[game, shown.sides.map((x) => ({ name: x.name, icon: x.icons[0] ?? null }))]] : [];
  }));
  return <ArcadeHub day={day} finals={finals} />;
}

// Each shown with its own site icon, kept in public/community/ (round 997, Matthew: "use the site's own icon"; Super
// Smash Flash 2 added at his request).
const OTHER_GAMES = [
  { name: "Smashdle", href: "https://smashdle.net/", icon: "/community/smashdle.png", line: "history.arcade.other.smashdle", color: "#c58bff", plate: false },
  { name: "Super Smash Flash 2", href: "https://www.supersmashflash.com/", icon: "/community/ssf2.png", line: "history.arcade.other.ssf2", color: "#ff5a4f", plate: true },
  // Fan mods (round 998): each links to its own official home.
  { name: "Project+", href: "https://projectplusgame.com/", icon: "/community/pplus.png", line: "history.arcade.other.pplus", color: "#3ddc97", plate: false },
  { name: "The Akaneia Build", href: "https://github.com/akaneia/akaneia-build/releases", icon: "/community/akaneia.png", line: "history.arcade.other.akaneia", color: "#5ee07e", plate: false },
  { name: "Smash Remix", href: "https://smashremix.net/", icon: "/community/smashremix.png", line: "history.arcade.other.remix", color: "#ffd447", plate: false },
  { name: "HewDraw Remix (HDR)", href: "https://hdr-development.github.io/", icon: "/community/hdr.png", line: "history.arcade.other.hdr", color: "#5ad16b", plate: false },
] as const;

export default function ArcadePage() {
  return (
    <section className="flex flex-col gap-5 p-4">
      {/* The hero inside ArcadeHub carries the name in big letters; this is the page's heading for screen readers. */}
      <h1 className="sr-only"><T k="history.arcade.title" /></h1>
      <Suspense fallback={<CardListSkeleton count={4} />}>
        <Tiles />
      </Suspense>
      {/* Other people's Smash games (Matthew, round 945: "lets also link to smashdle"). Smashy links to the
          community's work rather than copying it. */}
      <section aria-labelledby="arcade-other" className="flex flex-col gap-2">
        <h2 id="arcade-other" className="font-bold"><T k="history.arcade.other.title" /></h2>
        {/* Round 1323: said once here, not on every card; the cards are two to a row and half as tall. */}
        <p className="text-meta text-muted"><T k="history.arcade.other.notes" /></p>
        <div className="grid gap-2 sm:grid-cols-2">
          {OTHER_GAMES.map((g) => (
            <a key={g.href} href={g.href} target="_blank" rel="noopener noreferrer" className="arcade-tile card flex items-center gap-3 p-3" style={{ "--tile": g.color } as React.CSSProperties}>
              {/* eslint-disable-next-line @next/next/no-img-element -- the site's own small icon */}
              <img src={g.icon} alt="" width={44} height={44} className={`h-11 w-11 shrink-0 rounded-lg object-contain ${g.plate ? "bg-[#f4f1ff] p-1" : ""}`} />
              <span className="flex min-w-0 flex-col">
                <span className="font-bold">{g.name} ↗︎<NewTab /></span>
                <span className="text-meta text-muted"><T k={g.line} /></span>
              </span>
            </a>
          ))}
        </div>
      </section>
    </section>
  );
}
