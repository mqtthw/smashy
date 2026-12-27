// The two panels under the matchmaking ones (round 1668), the same for guests and members: the next events near you
// for this game, and something to do while you wait. Both work with nobody else on Smashy.
import Link from "next/link";
import { GAMES, type GameKey } from "@/lib/games";
import { getRegionEvents, getSavedUpcomingTournaments } from "@/lib/events";
import { eventRows } from "@/lib/eventRows";
import { dateBadgeParts, unixNow } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/core";
import { playPicks } from "@/lib/nearbyPicks";
import { regionName } from "@/lib/regions";
import { getViewerRegion } from "@/lib/viewerRegion";
import { isLadderGame } from "@/lib/ladder";
import Icon from "@/components/ui/Icon";

export async function PlayLocals({ game, userId }: { game: GameKey | null; userId: string | null }) {
  const [t, lang, region] = await Promise.all([getT(), getLang(), getViewerRegion(userId)]);
  // When the full list can't be made just now, the posted tournaments alone (no expected weeklies).
  const events = await getRegionEvents(region).catch(async () => ({ tournaments: await getSavedUpcomingTournaments(region).catch(() => null), expected: [] }));
  if (!events.tournaments) return null; // the page is about playing; it doesn't need a second error on it
  const picks = playPicks(eventRows(events.tournaments, events.expected, unixNow()), game);
  const place = regionName(region);
  return (
    <section className="card mx-4 mt-3 overflow-hidden">
      <h2 className="px-4 pt-4 pb-1 font-bold">{t("playnow.locals.title", { place })}</h2>
      {picks.length === 0 ? (
        <p className="px-4 pb-3 text-sm text-muted">{t("playnow.locals.none", { game: game ? GAMES[game].short : "Smash" })}</p>
      ) : (
        <ul className="divide-y divide-line">
          {picks.map((e) => {
            const d = dateBadgeParts(e.startAt, e.timezone, lang);
            return (
              <li key={e.key}>
                <Link href={e.href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface">
                  <span className="date-bubble" aria-hidden="true">
                    <span className="text-[0.625rem] font-bold text-brand">{d.month}</span>
                    <span className="text-lg font-bold">{d.day}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{e.name}</span>
                    {e.city && <span className="block truncate text-meta text-muted">{e.city}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link href={`/events?region=${encodeURIComponent(region)}`} className="block border-t border-line px-4 py-3 text-sm font-semibold text-brand hover:bg-surface">
        {t("browse.event.nearbyAll", { place })}
      </Link>
    </section>
  );
}

/** One trainer per game that has them; the older games go to the Arcade itself. */
const TRAINER: Partial<Record<GameKey, { href: string; title: MessageKey }>> = {
  melee: { href: "/arcade/l-cancel", title: "history.arcade.lc.title" },
  ultimate: { href: "/arcade/parry", title: "history.arcade.pa.title" },
  pplus: { href: "/arcade/kill", title: "history.arcade.fq.kill.title" },
};

export async function WhileYouWait({ game }: { game: GameKey | null }) {
  const t = await getT();
  const trainer = (game && TRAINER[game]) || { href: "/arcade", title: "history.arcade.title" as MessageKey };
  const ladder = !game || isLadderGame(game);
  return (
    <section className="mx-4 mt-6">
      <h2 className="mb-2 font-bold">{t("playnow.wait.title")}</h2>
      <div className={`doors ${ladder ? "doors-3" : ""}`}>
        <Link href={trainer.href} className="door"><span className="door-mark"><Icon name="gamepad" /></span> {t(trainer.title)} <Icon name="arrowRight" /></Link>
        {ladder && <Link href={game ? `/ladder?game=${game}` : "/ladder"} className="door"><span className="door-mark"><Icon name="trophy" /></span> {t("play.ranked.smashyLadder")} <Icon name="arrowRight" /></Link>}
        {/* Smashy's own free online brackets (round 1615). */}
        <Link href="/online" className="door"><span className="door-mark"><Icon name="calendar" /></span> {t("event.ours.title")} <Icon name="arrowRight" /></Link>
      </div>
    </section>
  );
}
