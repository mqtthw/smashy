// The page made for one member (round 1696; madeForYou.ts picks what's on it): their next local with a Going button, one
// trainer with their character already chosen, and top players of that character to follow. On "You're in" and /start.
import Link from "next/link";
import { Suspense } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import GameBadge from "@/components/GameBadge";
import EmailReminders from "@/components/email/EmailReminders";
import GoingButton from "@/components/events/GoingButton";
import TopPlayers from "@/components/stats/TopPlayers";
import Icon from "@/components/ui/Icon";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { characterName, type Main } from "@/lib/characters";
import { getRegionEvents, getSavedUpcomingTournaments } from "@/lib/events";
import { eventRows } from "@/lib/eventRows";
import { dateBadgeParts, formatEventDate, formatEventTime, unixNow } from "@/lib/format";
import type { GameKey } from "@/lib/games";
import type { MessageKey, Values } from "@/lib/i18n/core";
import { nextLocal, rsvpOf, trainerFor } from "@/lib/madeForYou";
import { RANKED_GAMES } from "@/lib/rankingQuery";
import { regionName } from "@/lib/regions";
import { getGoing } from "@/lib/rsvps";

export type StartFor = { userId: string; city: string | null; games: GameKey[]; mains: Main[]; region: string };
type Props = { me: StartFor; lang: string; t: (key: MessageKey, values?: Values) => string };

export default function MadeForYou(props: Props) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <NextLocal {...props} />
      </Suspense>
      <Practice {...props} />
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <Players {...props} />
      </Suspense>
    </div>
  );
}

/** Under it: the two things left that are worth doing, as plain buttons. */
export function StartDoors({ t }: Pick<Props, "t">) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link href="/" className="btn btn-md btn-primary">{t("feed.welcome.toFeed")}</Link>
      <Link href="/profile#startgg" className="btn btn-md btn-outline">{t("feed.welcome.claim")}</Link>
      <Link href="/new" className="btn btn-md btn-ghost">{t("feed.discuss.newToSmash")}</Link>
    </div>
  );
}

async function NextLocal({ me, lang, t }: Props) {
  const place = regionName(me.region);
  // When the full list can't be made just now, the posted tournaments alone (no expected weeklies).
  const events = await getRegionEvents(me.region).catch(async () => ({ tournaments: await getSavedUpcomingTournaments(me.region).catch(() => []), expected: [] }));
  const now = unixNow();
  const next = nextLocal(eventRows(events.tournaments, events.expected, now), me, now);
  const all = <Link href={`/events?region=${encodeURIComponent(me.region)}`} className="link text-sm font-semibold">{t("browse.event.nearbyAll", { place })}</Link>;
  if (!next) {
    return (
      <section aria-labelledby="start-local" className="card flex flex-col gap-2 p-4">
        <h2 id="start-local" className="font-bold">{t("feed.start.local")}</h2>
        <p className="text-sm text-muted">{t("feed.start.none", { place })}</p>
        {all}
      </section>
    );
  }
  const { row, near } = next;
  const { kind, ref } = rsvpOf(row);
  const going = await getGoing(kind, ref, me.userId).catch(() => ({ total: 0, interested: 0, mine: null, friends: [] }));
  const d = dateBadgeParts(row.startAt, row.timezone, lang);
  return (
    <section aria-labelledby="start-local" className="card flex flex-col gap-3 p-4">
      <h2 id="start-local" className="font-bold">{near ? t("feed.start.local") : t("feed.start.localIn", { place })}</h2>
      <Link href={row.href} className="group flex items-center gap-3">
        <span className="date-bubble" aria-hidden="true">
          <span className="text-[0.625rem] font-bold text-brand">{d.month}</span>
          <span className="text-lg font-bold">{d.day}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold group-hover:underline">{row.name}</span>
          <span className="block text-sm text-muted">{[`${formatEventDate(row.startAt, row.timezone, lang)} · ${formatEventTime(row.startAt, row.timezone, lang)}`, row.city].filter(Boolean).join(" · ")}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1">
            {row.games.slice(0, 3).map((g) => <GameBadge key={g.game} game={g.game} />)}
            {row.expected && <span className="badge border border-line text-muted">{t("browse.expected")}</span>}
          </span>
        </span>
        <Icon name="chevronRight" className="shrink-0 text-muted" />
      </Link>
      <GoingButton kind={kind} eventRef={ref} {...going} signedIn calendarHref={`${row.href}/calendar.ics`} bare />
      <Suspense fallback={null}>
        <EmailReminders userId={me.userId} button />
      </Suspense>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {all}
        {!me.city && <Link href="/profile/edit" className="link font-semibold">{t("feed.start.addCity")}</Link>}
      </p>
    </section>
  );
}

function Practice({ me, t }: Props) {
  const main = me.mains.find((m) => m.game === "melee" || m.game === "ultimate") ?? me.mains[0] ?? null;
  const trainer = trainerFor(main, me.games[0] ?? null);
  const name = main && trainer.own ? characterName(main.game, main.character) : null;
  return (
    <section aria-labelledby="start-practice" className="card p-4">
      <Link href={trainer.href} className="group flex items-center gap-3">
        {main && name && <CharacterIcon game={main.game} character={main.character} size={40} />}
        <span className="min-w-0 flex-1">
          <span id="start-practice" role="heading" aria-level={2} className="block font-bold group-hover:underline">{name ? t("feed.start.practiceAs", { name }) : t("feed.start.practice")}</span>
          <span className="block text-sm text-muted">{t("feed.start.oneMinute", { trainer: t(trainer.title) })}</span>
        </span>
        <Icon name="chevronRight" className="shrink-0 text-muted" />
      </Link>
    </section>
  );
}

function Players({ me, lang, t }: Props) {
  const main = me.mains.find((m) => RANKED_GAMES.includes(m.game)) ?? null;
  const game = main?.game ?? me.games.find((g) => RANKED_GAMES.includes(g)) ?? null;
  return game && <TopPlayers game={game} character={main?.character ?? null} userId={me.userId} orGame lang={lang} t={t} />;
}
