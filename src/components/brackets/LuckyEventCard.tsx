"use client";
// A finished Melee event as Lucky Stats rates it (round 1116, lib/luckyStats.ts), under the podium on its bracket page:
// its tier, the field's average rating, how many sets were upsets, the top 8 with each player's rating, how much it
// moved here and what their results were worth (performance rating), and the biggest rating gains among the top 32.
// With the credit Lucky Stats' terms ask for. Loads when scrolled near (useLuckyOnView); shows nothing until then, or
// when Lucky Stats doesn't have the event or can't answer.
import NewTab from "@/components/ui/NewTab";
import { useLuckyOnView } from "@/components/stats/useLuckyOnView";
import { useT } from "@/lib/i18n/client";
import { biggestGains, luckyEventHasStats, type LuckyEvent } from "@/lib/luckyStatsEvent";

const int = (n: number) => Math.round(n).toLocaleString();
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(Math.round(n)).toLocaleString()}`;

export default function LuckyEventCard({ source, eventId }: { source: string; eventId: string }) {
  const t = useT();
  // Smashy's own route sends what lib/luckyStatsEvent.ts already checked on the server.
  const { spot, data: event } = useLuckyOnView(`/api/luckystats/event/${source}/${encodeURIComponent(eventId)}`, (json) => {
    const e = (json as { event?: LuckyEvent | null }).event ?? null;
    return luckyEventHasStats(e) && Array.isArray(e.standings) ? e : null;
  });

  if (!event) return <div ref={spot} aria-hidden className="h-px" />;
  const top = event.standings.filter((s) => s.place <= 8);
  // The top 8's own changes are in the table: the gains list looks further down (places 9 to 32).
  const gains = biggestGains({ ...event, standings: event.standings.filter((s) => s.place > 8) });
  return (
    <section aria-labelledby="lucky-event-title" className="mx-4 mb-3 card flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="lucky-event-title" className="text-meta font-semibold uppercase tracking-wide text-muted">{t("people.lucky.title")}</h2>
        <a href={event.url} target="_blank" rel="noopener" className="link text-meta">{t("people.lucky.open")}<NewTab /></a>
      </div>

      <dl className="grid grid-cols-3 gap-3">
        {event.tier && (
          <div>
            <dt className="text-meta text-muted">{t("browse.lucky.tier")}</dt>
            <dd className="font-bold">{event.tier}</dd>
          </div>
        )}
        {event.avgRating !== null && (
          <div>
            <dt className="text-meta text-muted">{t("browse.lucky.field")}</dt>
            <dd className="font-bold tabular-nums">{int(event.avgRating)}</dd>
          </div>
        )}
        {event.upsets !== null && (
          <div>
            <dt className="text-meta text-muted">{t("browse.lucky.upsets")}</dt>
            <dd className="font-bold tabular-nums">{int(event.upsets)}</dd>
            {event.sets !== null && event.sets > 0 && <dd className="text-meta text-muted">{t("browse.lucky.ofSets", { sets: int(event.sets) })}</dd>}
          </div>
        )}
      </dl>

      {top.some((s) => s.elo !== null) && (
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-meta text-muted">{t("browse.lucky.top")}</caption>
          <thead>
            <tr className="text-meta text-muted">
              <th scope="col" className="w-8 text-left font-normal">#</th>
              <th scope="col" className="text-left font-normal">{t("browse.lucky.player")}</th>
              <th scope="col" className="text-right font-normal">{t("people.lucky.rating")}</th>
              <th scope="col" className="text-right font-normal">{t("browse.lucky.change")}</th>
              <th scope="col" className="text-right font-normal" title={t("browse.lucky.perfNote")}>{t("browse.lucky.perf")}</th>
            </tr>
          </thead>
          <tbody>
            {top.map((s) => (
              <tr key={`${s.place}-${s.tag}`} className="border-t border-line">
                <td className="py-1 tabular-nums text-muted">{s.place}</td>
                <td className="max-w-0 truncate py-1 font-semibold">{s.tag}</td>
                <td className="py-1 text-right tabular-nums">{s.elo !== null ? int(s.elo) : "–"}</td>
                <td className={`py-1 text-right tabular-nums ${s.delta !== null && s.delta > 0 ? "text-success" : "text-muted"}`}>{s.delta !== null ? signed(s.delta) : "–"}</td>
                <td className="py-1 text-right tabular-nums">{s.tpr !== null ? int(s.tpr) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {gains.length > 0 && (
        <div>
          <p className="text-meta text-muted">{t("browse.lucky.gains")}</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {gains.map((g) => (
              <li key={`${g.place}-${g.tag}`} className="rounded-[4px] bg-surface px-2.5 py-1 text-sm">
                <b>{g.tag}</b> <span className="text-success tabular-nums">{signed(g.delta!)}</span>{" "}
                <span className="text-meta text-muted">#{g.place}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-meta text-muted">{t("browse.lucky.perfNote")} {t("people.lucky.credit")}</p>
    </section>
  );
}
