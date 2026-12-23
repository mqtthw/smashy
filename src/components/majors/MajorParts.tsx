import Image from "next/image";
import LiveDot from "@/components/ui/LiveDot";
import Link from "next/link";
import GameBadge from "@/components/GameBadge";
import type { Major } from "@/lib/majors";
import Icon from "@/components/ui/Icon";
import { T } from "@/lib/i18n/client";
import { majorPlace } from "@/lib/majorText";
import { MajorDates, MajorPlace } from "./MajorText";

// Shared pieces for showing majors: the live banner on the feed and cards on the Events tab.

// Dates and places in any language: lib/majorText (MajorDates and MajorPlace write them in the visitor's).
export { majorDates, majorPlace } from "@/lib/majorText";

export { LiveDot };

/** The organizer's square logo, or a trophy when there is none. */
function MajorArt({ m }: { m: Major }) {
  return m.imageUrl ? (
    <Image src={m.imageUrl} alt="" width={240} height={240} loading="eager" className="ev-art" />
  ) : (
    <span aria-hidden="true" className="ev-art ev-art-none"><Icon name="trophy" /></span>
  );
}

/** Top-of-feed banner while majors are running. */
export function LiveMajorsBanner({ majors }: { majors: Major[] }) {
  if (majors.length === 0) return null;
  return (
    <section aria-labelledby="majors-now" className="flex flex-col gap-2 border-b border-line px-4 py-3">
      <h2 id="majors-now" className="sr-only"><T k="browse.majors.nowLabel" /></h2>
      {majors.map((m) => (
        <div key={m.slug} className="ev-now">
          <MajorArt m={m} />
          <div className="min-w-0 flex-1 py-2.5">
            <div className="flex h-5 flex-wrap items-center gap-1.5 overflow-hidden">
              <LiveDot />
              {m.games.map((g) => <GameBadge key={g} game={g} />)}
            </div>
            <p className="mt-1 truncate font-bold">{m.name}</p>
            <p className="truncate text-meta text-muted">
              <MajorPlace m={m} />
              {majorPlace(m) && m.entrants ? " · " : null}
              {m.entrants ? <T k="browse.entrants" values={{ n: m.entrants }} /> : null}
            </p>
          </div>
          <Link href={m.stream ? `/events/${m.slug}#watch` : `/events/${m.slug}`} className="btn btn-md btn-primary mr-3 shrink-0 self-center">
            {m.stream ? <T k="browse.majors.watch" /> : <T k="browse.results" />}
          </Link>
        </div>
      ))}
    </section>
  );
}

/** A major as a poster: the event's logo, the date on a plate across its foot, then the name, place and games. */
export function MajorCard({ m }: { m: Major }) {
  return (
    <Link href={`/events/${m.slug}`} className="ev-poster" data-live={m.live ? "" : undefined}>
      <span className="ev-poster-pic">
        <MajorArt m={m} />
        <span className="ev-poster-date">{m.live ? <T k="browse.majors.happeningNow" /> : <MajorDates m={m} />}</span>
      </span>
      <span className="ev-poster-name">{m.name}</span>
      <span className="truncate text-meta text-muted"><MajorPlace m={m} fallback={<T k="browse.locationTba" />} /></span>
      <span className="ev-poster-foot">
        <span className="flex flex-wrap gap-1">{m.games.map((g) => <GameBadge key={g} game={g} />)}</span>
        {m.entrants ? <span className="text-meta tabular-nums"><T k="browse.entrants" values={{ n: m.entrants }} /></span> : null}
      </span>
    </Link>
  );
}

/** Horizontal row of major cards (Events tab). */
export function MajorsRow({ majors }: { majors: Major[] }) {
  if (majors.length === 0) return null;
  return (
    <section aria-labelledby="majors-heading" className="flex flex-col gap-2 border-b border-line py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4">
        <h2 id="majors-heading" className="text-title font-bold"><T k="browse.majors.title" /></h2>
        <span className="flex items-baseline gap-3 text-meta text-muted">
          <T k="browse.majors.worldwide" />
          <Link href="/pickem" className="-my-1.5 py-1.5 font-semibold text-brand hover:underline"><T k="browse.majors.pickem" /></Link>
        </span>
      </div>
      <div className="scroll-fade flex gap-3 overflow-x-auto px-4 pb-1">
        {majors.map((m) => <MajorCard key={m.slug} m={m} />)}
      </div>
    </section>
  );
}
