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
import { CITY_MIN, citySlugFor } from "@/lib/cityEvents";
import { distanceLabel } from "@/lib/distance";
import { getCities, getRegionEvents, getSavedUpcomingTournaments } from "@/lib/events";
import { eventRows } from "@/lib/eventRows";
import { dateBadgeParts, formatEventDate, formatEventTime, unixNow } from "@/lib/format";
import type { GameKey } from "@/lib/games";
import type { MessageKey, Values } from "@/lib/i18n/core";
import { nextLocal, rsvpOf, trainerFor } from "@/lib/madeForYou";
import { getMajors, majorsFor } from "@/lib/majors";
import { RANKED_GAMES } from "@/lib/rankingQuery";
import { regionName } from "@/lib/regions";
import { getGoing } from "@/lib/rsvps";

export type StartFor = { userId: string; city: string | null; games: GameKey[]; mains: Main[]; region: string; /** A city they said they're close to (/start?near=austin), when their own isn't on the map. */ near?: string | null };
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
  const [events, cities] = await Promise.all([
    getRegionEvents(me.region).catch(async () => ({ tournaments: await getSavedUpcomingTournaments(me.region).catch(() => []), expected: [] })),
    getCities(me.region).catch(() => []),
  ]);
  const now = unixNow();
  const bySlug = new Map(cities.map((c) => [c.slug, c]));
  const near = me.near ? bySlug.get(me.near) : undefined;
  const city = near?.name ?? me.city;
  const at = (near ?? bySlug.get(citySlugFor(me.city)))?.at ?? null;
  const next = nextLocal(eventRows(events.tournaments, events.expected, now), { city, games: me.games }, now, at, (c) => bySlug.get(citySlugFor(c))?.at ?? null);
  const all = <Link href={`/events?region=${encodeURIComponent(me.region)}`} className="link text-sm font-semibold">{t("browse.event.nearbyAll", { place })}</Link>;
  if (!next) {
    return (
      <section aria-labelledby="start-local" className="card flex flex-col gap-2 p-4">
        <h2 id="start-local" className="font-bold">{t("feed.start.local")}</h2>
        <p className="text-sm text-muted">{t("feed.start.none", { place })}</p>
        <Elsewhere me={me} lang={lang} t={t} />
      </section>
    );
  }
  const { row, km } = next;
  // Nowhere to measure from: the busiest cities, to say which is closest. Not when the pick is in their own city anyway.
  const ask = at || next.near ? [] : cities.filter((c) => c.at && c.total >= CITY_MIN).slice(0, 5);
  const { kind, ref } = rsvpOf(row);
  const going = await getGoing(kind, ref, me.userId).catch(() => ({ total: 0, interested: 0, mine: null, friends: [] }));
  const d = dateBadgeParts(row.startAt, row.timezone, lang);
  return (
    <section aria-labelledby="start-local" className="card flex flex-col gap-3 p-4">
      <h2 id="start-local" className="font-bold">{next.near ? t("feed.start.local") : t("feed.start.localIn", { place })}</h2>
      <Link href={row.href} className="group flex items-center gap-3">
        <span className="date-bubble" aria-hidden="true">
          <span className="text-[0.625rem] font-bold text-brand">{d.month}</span>
          <span className="text-lg font-bold">{d.day}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold group-hover:underline">{row.name}</span>
          <span className="block text-sm text-muted">{[`${formatEventDate(row.startAt, row.timezone, lang)} · ${formatEventTime(row.startAt, row.timezone, lang)}`, row.city].filter(Boolean).join(" · ")}</span>
          {km !== null && city && <span className="block text-sm font-semibold">{t("feed.start.away", { distance: distanceLabel(km, lang), city })}</span>}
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
      {ask.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">{t("feed.start.closer")}</p>
          <div className="flex flex-wrap gap-2">
            {ask.map((c) => <Link key={c.slug} href={`/start?near=${encodeURIComponent(c.slug)}`} className="chip"><Icon name="pin" /> {c.name}</Link>)}
          </div>
        </div>
      )}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {all}
        {!me.city && <Link href="/profile/edit" className="link font-semibold">{t("feed.start.addCity")}</Link>}
      </p>
    </section>
  );
}

/** With nothing listed where they live: people to play online, and the next major for their game. */
async function Elsewhere({ me, lang, t }: Props) {
  const majors = await getMajors().catch(() => ({ upcoming: [] }));
  const major = majors.upcoming.find((m) => m.games.some((g) => (me.games as string[]).includes(g))) ?? majorsFor(majors.upcoming, me.games)[0];
  return (
    <p className="flex flex-col items-start gap-2 text-sm">
      <Link href={me.games[0] ? `/play?room=${me.games[0]}` : "/play"} className="link font-semibold">{t("feed.start.online")}</Link>
      {major && <Link href={`/events/${major.slug}`} className="link font-semibold">{t("feed.start.major", { name: major.name, date: formatEventDate(Date.parse(major.startAt) / 1000, major.timezone, lang) })}</Link>}
    </p>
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
      {/* Over half of members never picked one, and this card and the next are about it (round 1703). */}
      {me.mains.length === 0 && <Link href="/profile/edit#edit-mains" className="link mt-3 inline-block text-sm font-semibold">{t("feed.start.addMain")}</Link>}
    </section>
  );
}

function Players({ me, lang, t }: Props) {
  const main = me.mains.find((m) => RANKED_GAMES.includes(m.game)) ?? null;
  const game = main?.game ?? me.games.find((g) => RANKED_GAMES.includes(g)) ?? null;
  return game && <TopPlayers game={game} character={main?.character ?? null} userId={me.userId} orGame lang={lang} t={t} />;
}
