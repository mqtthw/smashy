import { GAMES, type GameKey } from "@/lib/games";

/** Which game: a tint of its color with a bar of it down the left (look/icons.css). */
export default function GameBadge({ game, entrants }: { game: GameKey; entrants?: number | null }) {
  return (
    <span className="badge game-badge" data-game={game}>
      {GAMES[game].short}
      {entrants ? <span className="font-normal">· {entrants}</span> : null}
    </span>
  );
}
