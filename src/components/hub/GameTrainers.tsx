// The Arcade trainers for a game, as plain links on its page and on each of its characters' pages (round 1636):
// someone reading up on a character can practice right away, and Google finds the trainers from these pages.
import Link from "next/link";
import { GAME_TRAINERS } from "@/lib/arcadePages";
import type { GameKey } from "@/lib/games";
import type { MessageKey, Values } from "@/lib/i18n/core";

export const hasTrainers = (game: GameKey) => !!GAME_TRAINERS[game];

export default function GameTrainers({ game, t }: { game: GameKey; t: (key: MessageKey, values?: Values) => string }) {
  const trainers = GAME_TRAINERS[game];
  if (!trainers) return null;
  return (
    <section aria-labelledby="trainers" className="card flex flex-col gap-3 p-4">
      <h2 id="trainers" className="scroll-mt-16 font-bold">{t("media.char.trainers")}</h2>
      <div className="flex flex-wrap gap-2">
        {trainers.map(([page, title]) => (
          <Link key={page} href={`/arcade/${page}`} prefetch={false} className="btn btn-sm btn-outline">{t(title)}</Link>
        ))}
      </div>
    </section>
  );
}
