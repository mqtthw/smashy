"use client";

import { useOptimistic, useTransition } from "react";
import { setPingGame } from "@/app/play/actions";
import { GAMES } from "@/lib/games";
import type { PlayGame } from "@/lib/playGames";
import { useT } from "@/lib/i18n/client";
import Icon from "@/components/ui/Icon";
import { runAction } from "@/components/ui/Toaster";

/** One tap to get (or stop) an alert when someone wants to play this game, sets a time, or types @matchmaking in its chat. */
export default function PingToggle({ game, on }: { game: PlayGame; on: boolean }) {
  const t = useT();
  const [value, setValue] = useOptimistic(on);
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={value}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          setValue(!value);
          await runAction(() => setPingGame(game, !value)); // says so if it didn't save (round 1625)
        })
      }
      title={t("playnow.ping.help", { game: GAMES[game].short })}
      className="ping-toggle btn btn-md btn-outline max-w-full whitespace-normal text-left inline-flex items-center gap-1"
    >
      <Icon name="bell" /> {value ? t("playnow.ping.on") : t("playnow.ping.off")}
    </button>
  );
}
