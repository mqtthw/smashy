"use client";

import { useState, useTransition } from "react";
import { askToPlay } from "@/app/play/actions";
import { GAMES } from "@/lib/games";
import { hitSpark } from "@/lib/hitSpark";
import type { PlayGame } from "@/lib/playGames";
import { useT } from "@/lib/i18n/client";
import { tryAction } from "./tryAction";

/**
 * "Ask to play": sends them a "wants to play now" alert. With more than one game to pick from, a small
 * menu picks the game first.
 */
export default function AskToPlayButton({ to, games, className = "btn btn-sm btn-primary" }: { to: string; games: PlayGame[]; className?: string }) {
  const t = useT();
  const [picked, setGame] = useState<PlayGame | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  // Until someone picks, it follows the page's game (it kept Melee after moving to the Ultimate tab, round 1625).
  const game = picked && games.includes(picked) ? picked : games[0];
  if (!game) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {!msg?.ok && games.length > 1 && (
        <select value={game} onChange={(e) => setGame(e.target.value as PlayGame)} aria-label={t("playnow.ask.game")} className="field px-2 py-1 text-sm pointer-coarse:min-h-10">
          {games.map((g) => <option key={g} value={g}>{GAMES[g].short}</option>)}
        </select>
      )}
      {!msg?.ok && (
        <button
          type="button"
          disabled={pending}
          onClick={(e) => {
            const button = e.currentTarget;
            startTransition(async () => {
              const res = await tryAction(() => askToPlay(to, game), t("common.offline"));
              if (!res.error) hitSpark(button);
              setMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: t("playnow.ask.sent") });
            });
          }}
          className={className}
        >
          {games.length > 1 ? t("playnow.ask.button") : t("playnow.ask.buttonGame", { game: GAMES[game].short })}
        </button>
      )}
      {/* Always here, so a screen reader hears the answer when it comes. */}
      <span role="status" className={`text-sm empty:hidden ${msg?.ok ? "text-muted" : "text-danger"}`}>{msg?.text}</span>
    </span>
  );
}
