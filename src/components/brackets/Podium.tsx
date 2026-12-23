import Icon from "@/components/ui/Icon";
import CopyResults from "@/components/host/CopyResults";
import { podiumPlacements, type Podium as PodiumData } from "@/lib/brackets/podium";
import { resultsText, type ResultsWords } from "@/lib/resultsText";
import type { SetPlayer } from "@/lib/brackets/types";
import { T } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import PlaceMark from "@/components/ui/PlaceMark";
import FindPlayerButton from "./FindPlayerButton";

// Names start that player's path in the bracket below (round 1606).
const tag = (p: SetPlayer) => (
  <FindPlayerButton name={p.name} className="font-semibold">
    {p.prefix && <span className="font-normal text-muted">{p.prefix} </span>}
    {p.name}
  </FindPlayerButton>
);

/**
 * A finished bracket's winner on one line, opening to the Top 3 (or Top 8) and "Copy results". `words`: the copied text's title and "full bracket" line in
 * the reader's language (from the page, which reads it on the server). `standings`: the event's
 * places beyond the Top 3 when known (start.gg), so "Copy results" pastes a Top 8.
 */
export default function Podium({ podium, name, url, words, standings }: { podium: PodiumData; name: string; url: string; words?: ResultsWords; standings?: { place: number; tag: string; prefix?: string | null }[] }) {
  const placements = standings?.length ? standings.map((s, i) => ({ id: String(i), place: s.place, tag: s.prefix ? `${s.prefix} | ${s.tag}` : s.tag })) : podiumPlacements(podium);
  const text = resultsText(name, placements, (id) => placements.find((p) => p.id === id)?.tag ?? null, url, standings?.length ? 8 : 3, words);
  const rows: [MessageKey, number, SetPlayer][] = [["event.place.first", 1, podium.first], ["event.place.nd", 2, podium.second]];
  if (podium.third) rows.push(["event.place.rd", 3, podium.third]);
  // Places 4 to 8 when the event's standings are known (start.gg), under the medals: two columns read
  // down the left one first, like the Top 8 picture.
  const rest = (standings ?? []).filter((s) => s.place > 3 && s.place <= 8);
  // Folded to one line (round 1574): the winner, and "Top 8" to open the rest. The box used to push
  // the bracket itself off a phone's first screen. A plain <details>, so it needs no script.
  return (
    <details className="group card mx-4 mb-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 p-3 [&::-webkit-details-marker]:hidden">
        <PlaceMark place={1} />
        <span className="sr-only"><T k="event.place.first" values={{ n: 1 }} />:</span>
        {tag(podium.first)}
        <span className="ml-auto flex shrink-0 items-center gap-1 text-meta font-semibold uppercase tracking-wide text-muted">
          {rest.length ? <T k="event.pic.top" values={{ n: 3 + rest.length }} /> : <T k="browse.podium.top3" />}
          <span aria-hidden="true" className="transition-transform group-open:rotate-180 motion-reduce:transition-none"><Icon name="chevronDown" /></span>
        </span>
      </summary>
      <div className="px-3 pb-3">
        <ol className="flex flex-col gap-1">
          {rows.slice(1).map(([place, n, p]) => (
            <li key={n} className="flex min-w-0 items-center gap-2">
              <PlaceMark place={n} />
              <span className="sr-only"><T k={place} values={{ n }} />:</span>
              {tag(p)}
            </li>
          ))}
        </ol>
        {rest.length > 0 && (
          <ol className="mt-1.5 grid grid-flow-col grid-cols-2 gap-x-4 gap-y-1 border-t border-line pt-1.5 text-sm" style={{ gridTemplateRows: `repeat(${Math.ceil(rest.length / 2)}, auto)` }}>
            {rest.map((s, i) => (
              <li key={i} className="flex min-w-0 items-center gap-2">
                <PlaceMark place={s.place} size="sm" />
                <FindPlayerButton name={s.tag}>{s.prefix && <span className="text-muted">{s.prefix} </span>}{s.tag}</FindPlayerButton>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-2">
          <CopyResults text={text} />
        </div>
      </div>
    </details>
  );
}
