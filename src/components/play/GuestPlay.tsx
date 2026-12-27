// Play for someone who hasn't joined (round 1668): the same two panels members get, with counts and times but no names.
// It used to be a sign-up card describing them.
import Link from "next/link";
import GameBadge from "@/components/GameBadge";
import EmptyNote from "@/components/social/EmptyNote";
import Hint from "@/components/ui/Hint";
import LocalTime from "@/components/ui/LocalTime";
import { GAMES } from "@/lib/games";
import { getT } from "@/lib/i18n/server";
import { getPublicPlayBoard } from "@/lib/playNow";
import type { PlayGame } from "@/lib/playGames";
import { signInPath } from "@/lib/returnTo";

export default async function GuestPlay({ game, room }: { game: PlayGame | null; room: string }) {
  const [t, board] = await Promise.all([getT(), getPublicPlayBoard(game)]);
  const join = signInPath(`/play?room=${room}`);
  return (
    <>
      <section className="lobby">
        <h2 className="lobby-title">{t("play.guestTitle")} <Hint>{t("play.guestBody")}</Hint></h2>
        {board && (board.looking > 0 ? (
          <p className="looking-on"><span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-success" /> {t("playnow.now.count", { n: board.looking })}</p>
        ) : (
          <p className="text-muted">{t("playnow.now.noneGuest")}</p>
        ))}
        <Link prefetch={false} href={join} className="btn btn-lg btn-primary btn-hero self-start">{t("play.join")}</Link>
      </section>
      {board && (
        <section id="times" className="lobby scroll-mt-16">
          <h2 className="lobby-title">{t("playnow.times.title")} <Hint>{t("playnow.times.hint")}</Hint></h2>
          {board.times.length === 0 ? (
            <EmptyNote icon="calendar">{t("playnow.times.noneGuest")}</EmptyNote>
          ) : (
            <ul className="seats">
              {board.times.map((x) => (
                <li key={x.id} className="lobby-row">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    {!game && <GameBadge game={x.game} />}
                    <span className="min-w-0 flex-1 basis-40">
                      <b className="block">{game && `${GAMES[game].short} · `}<LocalTime iso={x.at} style="dayDateTime" /></b>
                      <span className="block text-meta text-muted">{t(`play.skill.${x.skill}`)} · {t("playnow.times.in", { n: x.players })}</span>
                    </span>
                    <Link prefetch={false} href={join} className="btn btn-sm btn-outline">{t("playnow.times.join")}</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
