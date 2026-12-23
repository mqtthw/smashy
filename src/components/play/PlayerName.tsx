"use client";

import Link from "next/link";
import { useState } from "react";
import { playerCard } from "@/app/play/actions";
import type { PlayGame } from "@/lib/playGames";
import { useDismiss } from "@/lib/useDismiss";
import { useT } from "@/lib/i18n/client";
import AskToPlayButton from "./AskToPlayButton";
import Floating from "./Floating";

/** A name in room chat or on a lobby: tap it for a small card (their profile, and "Ask to play" in a game's room). */
export default function PlayerName({ id, tag, game, mine }: { id: string; tag: string; game: PlayGame | null; mine: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  // "offline": it couldn't be asked for, so the next opening asks again.
  const [card, setCard] = useState<{ tag: string; handle: string } | null | undefined | "offline">(undefined);
  const box = useDismiss<HTMLSpanElement>(open, () => setOpen(false));

  if (mine) return <b className="text-brand">{tag}</b>;
  return (
    <span ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (!open && (card === undefined || card === "offline")) {
            setCard(undefined);
            playerCard(id).then(setCard, () => setCard("offline"));
          }
        }}
        className="font-bold break-words hover:underline"
      >
        {tag}
      </button>
      {open && (
        <Floating label={tag} className="flex w-60 flex-col gap-2 pop-panel p-3 text-sm">
          <span className="font-semibold break-words">{tag}</span>
          {card === undefined ? (
            <span className="text-muted">{t("playnow.card.loading")}</span>
          ) : card === null || card === "offline" ? (
            <span className="text-muted">{t(card === null ? "play.err.gone" : "common.offline")}</span>
          ) : (
            <>
              <Link href={`/u/${card.handle}`} className="link">{t("playnow.card.profile")}</Link>
              {game && <AskToPlayButton to={id} games={[game]} />}
            </>
          )}
        </Floating>
      )}
    </span>
  );
}
