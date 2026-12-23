import type { ReactNode } from "react";
import Link from "next/link";
import MainBadge from "@/components/MainBadge";
import Avatar from "@/components/ui/Avatar";
import { characterName, type Main } from "@/lib/characters";
import { GAMES } from "@/lib/games";
import { pixelArtIcon, stockIconUrl } from "@/lib/mainBadge";

/**
 * The top of a profile: a player's card, like a slot on a select screen. The picture stands on a leaning plate, the
 * tag and where they're from beside it, their buttons at the end (under it on a phone). `children` go below.
 */
export default function PlayerCard({ tag, picture, handle, line, actions, children }: { tag: string; picture: string | null; handle: ReactNode; line?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="player-card">
      <div className="player-top">
        <Avatar name={tag} src={picture} size="lg" className="player-pic" />
        <div className="player-id">
          <h1 className="title-plain text-2xl">{tag}</h1>
          <p className="text-muted">{handle}</p>
          {line}
        </div>
        {actions && <div className="player-actions">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Their mains as select-screen slots, each opening the character's page. */
export function MainSlots({ mains, label }: { mains: Main[]; label: string }) {
  if (!mains.length) return null;
  return (
    <ul className="main-slots" aria-label={label}>
      {mains.map((m) => {
        const icon = stockIconUrl(m);
        return (
          <li key={`${m.game}-${m.character}`}>
            <Link href={`/games/${m.game}/${m.character}`} className="main-slot">
              <span className="main-slot-pic">
                {icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={icon} alt="" width={36} height={36} style={{ imageRendering: pixelArtIcon(icon, 36) ? "pixelated" : undefined }} />
                ) : (
                  <MainBadge main={m} />
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{characterName(m.game, m.character)}</span>
                <span className="block text-meta text-muted">{GAMES[m.game].short}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
